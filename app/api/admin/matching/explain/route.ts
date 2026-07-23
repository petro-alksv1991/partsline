/**
 * GET /api/admin/matching/explain — DIAGNOSTIC de parité catalogue (sprint parity, READ-ONLY).
 *
 * Décompose, pour un (véhicule, catégorie[, sku]), la PREUVE de chaque SKU affiché : OWN_LINK / PROXY_JUMEAU /
 * PROXY_M_ONLY / TOLERANT_REF / BRIDGE_SHAFER / V3_FALLBACK / NONE (cf. lib/matching/explain.ts). Réutilise les
 * CHEMINS PROD (resolvePlateWithMeta + vehicleLookupCache, resolveNodeIds, classifyStockV4) — le verdict n'est
 * PAS réimplémenté ; seule la provenance (own vs jumeau, P vs M) est ajoutée.
 *
 * GARDE (LOCK 3) : 404 si MATCHING_EXPLAIN_ENABLED est off OU l'en-tête x-explain-secret est absent/incorrect
 * (on ne révèle pas l'existence de la route). Le secret et le payload VIS brut ne sont JAMAIS journalisés.
 * AUCUNE écriture (override / état de matching).
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { resolvePlateWithMeta } from '@/lib/vis';
import { getVehicleDetails } from '@/lib/tecdoc';
import { getEngineIds, fetchLinkedLegacyIdsByChannel, fetchArticleMetaByLegacyId } from '@/lib/matching/engine';
import { v4PathOf, productOwnIdentity } from '@/lib/matching/v4';
import { classifyStockV4 } from '@/lib/matching/apply';
import { classifyProof, type ProofInput, type OverrideStatus } from '@/lib/matching/explain';
import { resolveNodeIds } from '@/lib/category-match';
import { isSensitiveSlug } from '@/lib/matching/constructor-groups';
import { genericIdsForSlug } from '@/lib/matching/generic-ids';
import { getMatchingConfig, effectiveConfigPublic } from '@/lib/matching/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Auth endpoint via le sous-bloc explain de la config unique (sprint E) — plus de process.env ici.
const enabled = () => getMatchingConfig().explain.enabled;
const notFound = () => new NextResponse('Not Found', { status: 404 });

// Comparaison à temps ~constant du secret (évite l'oracle de timing ; longueurs différentes → false direct).
function secretOk(got: string | null): boolean {
  const want = getMatchingConfig().explain.secret;
  if (!want || !got || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

const CAP_MODEL = 30; // limite dure de produits classés (garde-fou perf/rate-limit)

export async function GET(req: NextRequest) {
  // ── Garde 404 (jamais 401 : on ne révèle pas la route) ──
  if (!enabled() || !secretOk(req.headers.get('x-explain-secret'))) return notFound();

  const sp = req.nextUrl.searchParams;
  const plate = sp.get('plate')?.trim() || null;
  const ktypeRaw = sp.get('ktype');
  const category = sp.get('category')?.trim() || '';
  const skuFilter = sp.get('sku')?.trim() || null;
  if (!category) return NextResponse.json({ ok: false, error: 'category (slug) requis' }, { status: 400 });
  if (!plate && !ktypeRaw) return NextResponse.json({ ok: false, error: 'plate OU ktype requis' }, { status: 400 });

  const log = logger.child({ handler: 'GET /api/admin/matching/explain' }); // NB : ne jamais logger secret ni VIS brut

  // ── Étape 0 : résolution véhicule (chemin prod : cache DB 30j → resolvePlateWithMeta) ──
  let kType: number;
  let cacheHit = false;
  let visVehicle: { kTypeNumber: number; carName: string; mfrName: string } | null = null;
  try {
    if (ktypeRaw) {
      kType = parseInt(ktypeRaw, 10);
      if (Number.isNaN(kType)) return NextResponse.json({ ok: false, error: 'ktype invalide' }, { status: 400 });
    } else {
      const normalizedPlate = plate!.replace(/[\s-]/g, '').toUpperCase();
      const cached = await prisma.vehicleLookupCache.findUnique({ where: { plate: normalizedPlate } }).catch(() => null);
      if (cached && (Date.now() - cached.createdAt.getTime()) / 86_400_000 < 30) {
        kType = cached.kTypeNumber; cacheHit = true;
        visVehicle = { kTypeNumber: cached.kTypeNumber, carName: cached.carName, mfrName: cached.mfrName };
      } else {
        const meta = await resolvePlateWithMeta(normalizedPlate);
        if (!meta.vehicles.length) return NextResponse.json({ ok: false, error: 'Véhicule non trouvé' }, { status: 404 });
        const v = meta.vehicles[0];
        kType = v.kTypeNumber;
        visVehicle = { kTypeNumber: v.kTypeNumber, carName: v.carName, mfrName: v.mfrName };
      }
    }
  } catch {
    return NextResponse.json({ ok: false, error: 'Erreur résolution véhicule' }, { status: 502 });
  }

  // ── Étape 1 : contexte véhicule (description VIS pour le check S2 humain) + nodeIds + engines ──
  const [details, nodeRes, engineIds] = await Promise.all([
    getVehicleDetails(kType).catch(() => null),
    resolveNodeIds(kType, category).catch(() => ({ nodeIds: [] as number[] })),
    getEngineIds(kType).catch(() => [] as number[]),
  ]);
  const nodeIds = nodeRes.nodeIds ?? [];
  const vehicleDescription = details ? {
    make: details.mfrName, model: details.vehicleModelSeriesName, description: details.description,
    engineCode: details.engineCode, engineType: details.engineType, fuel: details.fuelType,
    powerKw: details.powerKw, powerHp: details.powerHp,
    yearsFrom: details.constructionIntervalFrom, yearsTo: details.constructionIntervalTo,
    linkageType: details.subLinkageTargetType,
  } : null;

  // ── Étape 2 : stock de la catégorie (slug ou parent-slug), en stock, actif ──
  const stockRows = await prisma.product.findMany({
    where: {
      AND: [
        { OR: [{ category: { slug: category } }, { category: { parent: { slug: category } } }] },
        { isActive: true },
        { OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
        ...(skuFilter ? [{ OR: [{ sku: skuFilter }, { code: skuFilter }] }] : []),
      ],
    },
    select: { id: true, sku: true, code: true, crossCode: true, title: true },
  }).catch(() => [] as { id: number; sku: string | null; code: string | null; crossCode: string | null; title: string }[]);

  if (!stockRows.length) {
    return NextResponse.json({
      ok: true, vehicle: { input: { plate, ktype: ktypeRaw ? kType : undefined }, ktypeResolved: kType, cacheHit, visVehicle, vehicleDescription, engineTargets: engineIds },
      category: { slug: category, nodeIds }, linkedSet: { source: 'live', countP: 0, countM: 0 }, products: [],
    });
  }
  const capped = stockRows.slice(0, CAP_MODEL);

  // ── Étape 3 : VERDICT via chemin prod (classifyStockV4, flag OWN_LINK_STRICT off) ──
  const opts = { engineIds, sensitiveOf: () => isSensitiveSlug(category), genericIdsOf: () => genericIdsForSlug(category) };
  const classified = await classifyStockV4(kType, nodeIds, capped, category, opts);
  const decById = new Map(classified.map(r => [r.product.id, r]));

  // ── Étape 4 : PROVENANCE — sets liés par canal pour les candidats des produits v4_pair (fetch ciblé, rapide) ──
  const candSet = new Set<number>();
  const idnByProduct = new Map<number, { path: ReturnType<typeof v4PathOf>['path']; own: number[]; primary: number[]; tolerant: number[] }>();
  for (const p of capped) {
    const r = v4PathOf(p, category);
    const own = r.path === 'v4_pair' ? productOwnIdentity(p) : [];
    idnByProduct.set(p.id, { path: r.path, own, primary: r.primary, tolerant: r.tolerant });
    if (r.path === 'v4_pair') for (const id of [...r.primary, ...r.tolerant]) candSet.add(id);
  }
  const { P: linkedP, M: linkedM } = candSet.size
    ? await fetchLinkedLegacyIdsByChannel(kType, [...candSet], { engineIds }).catch(() => ({ P: new Set<number>(), M: new Set<number>() }))
    : { P: new Set<number>(), M: new Set<number>() };

  // ── Étape 5 : overrides (lecture LIVE, jamais d'écriture) ──
  const ov = await prisma.productKtypeOverride.findMany({
    where: { kTypeNumber: kType, productId: { in: capped.map(p => p.id) } },
    select: { productId: true, status: true },
  }).catch(() => []);
  const ovMap = new Map<number, OverrideStatus>(ov.map((o): [number, OverrideStatus] => [o.productId, String(o.status) as OverrideStatus]));

  // ── Étape 6 : classifyProof partagé + enrichissement marque des jumeaux ──
  const matchedIds = new Set<number>();
  const proofByProduct = new Map<number, ReturnType<typeof classifyProof>>();
  for (const p of capped) {
    const idn = idnByProduct.get(p.id)!;
    const dec = decById.get(p.id)?.decision;
    const input: ProofInput = {
      path: idn.path, own: idn.own, primary: idn.primary, tolerant: idn.tolerant, linkedP, linkedM,
      v3: idn.path !== 'v4_pair' ? { compatible: dec?.compatible ?? false, reason: dec?.reason ?? null } : undefined,
      overrideStatus: ovMap.get(p.id) ?? null,
    };
    const proof = classifyProof(input);
    proofByProduct.set(p.id, proof);
    for (const m of proof.matchedLegacyIds) matchedIds.add(m.legacyId);
    for (const id of idn.own) matchedIds.add(id); // pour afficher la marque de l'identité propre aussi
  }
  const meta = matchedIds.size ? await fetchArticleMetaByLegacyId([...matchedIds]).catch(() => new Map()) : new Map();

  const GATE_REASONS = new Set(['strict_scoped_hidden', 't2_dimension_mismatch']);
  const products = capped.map(p => {
    const idn = idnByProduct.get(p.id)!;
    const proof = proofByProduct.get(p.id)!;
    const dec = decById.get(p.id)?.decision;
    const ovStatus = ovMap.get(p.id) ?? null;
    const ownSet = new Set(idn.own);
    const jumeauIds = idn.primary.filter(id => !ownSet.has(id));
    const m = (id: number) => meta.get(id) as { mfrName: string; articleNumber: string } | undefined;
    // Gate actif (STRICT_SCOPED / T2) → dec.compatible reflète le masquage ; classifyProof (base) ne le voit pas.
    const gateReason = GATE_REASONS.has(String(dec?.reason)) ? (dec!.reason as string) : null;
    const engineCompatible = Boolean(dec?.compatible);                 // gate-aware (classifyStockV4)
    const finalVisible = ovStatus !== 'incompatible' && (engineCompatible || ovStatus === 'compatible'); // = route
    const finalReason = gateReason && !engineCompatible && ovStatus !== 'compatible'
      ? `Caché par gate ${gateReason}.` : (gateReason && ovStatus === 'compatible'
        ? `Gate ${gateReason} mais rescoussé par allowlist.` : proof.finalReason);
    // Garde de parité : classifyProof (base) == décision moteur. Si un gate a masqué, la base était compatible.
    const verdictParityOk = idn.path !== 'v4_pair' ? true : gateReason ? (proof.verdict === 'compatible') : ((proof.verdict === 'compatible') === engineCompatible);
    return {
      productId: p.id, sku: p.sku, code: p.code, brand: brandOf(p.title),
      path: idn.path, channel: proof.channel, proofClass: proof.proofClass, verdict: proof.verdict, comparable: proof.comparable, ownIdentityPresent: proof.ownIdentityPresent,
      gateReason,
      identity: {
        ownLegacyIds: idn.own,
        jumeauLegacyIds: jumeauIds.map(id => ({ legacyId: id, brand: m(id)?.mfrName ?? null, articleNumber: m(id)?.articleNumber ?? null })),
        tolerantLegacyIds: idn.tolerant,
      },
      matchedLegacyIds: proof.matchedLegacyIds.map(x => ({ ...x, brand: m(x.legacyId)?.mfrName ?? null, articleNumber: m(x.legacyId)?.articleNumber ?? null })),
      override: { status: ovStatus },
      finalVisible,
      finalReason,
      verdictParityOk,
    };
  });

  const parityMismatches = products.filter(x => !x.verdictParityOk).length;
  log.info({ kType, category, nodeIds, stock: stockRows.length, classified: capped.length, parityMismatches }, 'explain done');

  return NextResponse.json({
    ok: true,
    effectiveConfig: effectiveConfigPublic(),   // mode + booléens résolus (secret exclu) — on sait ce que prod exécute
    vehicle: { input: { plate, ktype: ktypeRaw ? kType : undefined }, ktypeResolved: kType, cacheHit, visVehicle, vehicleDescription, engineTargets: engineIds },
    category: { slug: category, nodeIds },
    linkedSet: { source: 'live', countP: linkedP.size, countM: linkedM.size },
    truncatedToCap: stockRows.length > CAP_MODEL ? CAP_MODEL : null,
    parityMismatches,
    products,
  });
}

// Marque produit — heuristique légère depuis le titre (1er token ALL-CAPS ≥3). Diagnostic, non normatif.
function brandOf(title: string): string | null {
  const m = (title.toUpperCase().match(/\b[A-Z][A-Z+.\-/]{2,}\b/) ?? [])[0];
  return m ?? null;
}
