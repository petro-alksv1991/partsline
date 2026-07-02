/**
 * AUDIT TECDOC — Partie 4 (tests empiriques, LECTURE SEULE).
 * N'importe QUE des fonctions existantes (../../lib) — ne modifie aucun fichier.
 * Capture les payloads request/response bruts TecDoc dans scripts/audit/.audit-raw.json
 * et écrit un fragment Markdown scripts/audit/part4-results.md (repris dans AUDIT_TECDOC.md).
 *
 * Test A : reproduction de faux positifs — 5 véhicules × 4 catégories sensibles.
 *          Pipeline SANS gate (=/api/search/results) vs AVEC gate (=/api/category/products) ;
 *          chaque produit affiché sans-gate est confronté au linkage réel searchType=0.
 * Test B : sanity kTypes 992/733/2481/5853 via getVehicleIdsByKTypeNumber (méthode brute).
 * Test C : couverture LCV — Trafic III 105905, counts getArticles linkageTargetType V vs P vs L.
 *
 * Usage : DATABASE_URL=<prod> npx tsx scripts/audit/run.ts
 */
import * as dotenv from 'dotenv'; dotenv.config({ quiet: true });
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { resolveNodeIds, sharePartType } from '../../lib/category-match';
import { buildOemSet, matchAndScoreOemSet, getRefs, normalize, isSubcomponentDescription } from '../../lib/oem-match';
import { getVehicleDetails, inferLinkageTargetType, type LinkageTargetType } from '../../lib/tecdoc';

const url = process.env.DATABASE_URL ?? '';
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: strip(url), ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: false } }) });

const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const ENDPOINT = '/services/TecdocToCatDLB.jsonEndpoint';
const API_KEY = process.env.TECDOC_API_KEY!;
const PROVIDER = parseInt(process.env.TECDOC_PROVIDER_ID!, 10);

const captures: any[] = [];
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let last = 0;
async function raw(label: string, body: Record<string, unknown>): Promise<any> {
  const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now();
  try {
    const res = await fetch(`${BASE}${ENDPOINT}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': API_KEY }, body: JSON.stringify(body) });
    if (!res.ok) { captures.push({ label, request: body, error: `HTTP ${res.status}` }); return null; }
    const json = await res.json();
    // capture allégée : on ne garde pas les milliers d'articles complets
    const light = json?.articles ? { ...json, articles: json.articles.slice(0, 3), _articlesTotal: json.articles.length } : json;
    captures.push({ label, request: body, responseSummary: { totalMatchingArticles: json?.totalMatchingArticles, maxAllowedPage: json?.maxAllowedPage, articlesReturned: json?.articles?.length, sample: light?.articles } });
    return json;
  } catch (e: any) { captures.push({ label, request: body, error: e?.message }); return null; }
}

const bodyGetArticles = (kType: number, nodeIds: number[] | undefined, lt: string, perPage: number) => ({
  getArticles: { articleCountry: 'FR', provider: PROVIDER, lang: 'fr', perPage, page: 1, includeOEMNumbers: true, includeGenericArticles: true, linkageTargetId: kType, linkageTargetType: lt, ...(nodeIds && nodeIds.length ? { assemblyGroupNodeIds: nodeIds } : {}) },
});
const bodyExact = (art: string, kType?: number, lt: string = 'P') => ({
  getArticles: { articleCountry: 'FR', provider: PROVIDER, lang: 'fr', perPage: 5, page: 1, searchQuery: art, searchType: 0, searchMatchType: 'exact', ...(kType !== undefined ? { linkageTargetId: kType, linkageTargetType: lt } : {}) },
});
const bodyVehicleByKType = (kType: number) => ({
  getVehicleIdsByKTypeNumber: { provider: PROVIDER, lang: 'fr', linkageTargetCountry: 'fr', typeNumber: kType, articleCountry: 'FR' },
});

type RawArt = { articleNumber: string; oemNumbers?: { articleNumber: string }[]; genericArticles?: { genericArticleDescription?: string }[] };
const toLib = (a: RawArt[]) => a.map(x => ({ articleNumber: x.articleNumber, oemNumbers: (x.oemNumbers ?? []).map(o => ({ articleNumber: o.articleNumber })), genericArticleDescription: x.genericArticles?.[0]?.genericArticleDescription ?? null }));
async function linkage(art: string, kType: number | undefined, lt: LinkageTargetType, label: string): Promise<number> {
  if (!art) return -1; const r = await raw(label, bodyExact(art, kType, lt)); return r ? (r.totalMatchingArticles ?? r.articles?.length ?? 0) : -1;
}

// 4 familles de catégories sensibles → on choisit le slug DB en stock le plus fourni.
const FAMILIES: Record<string, RegExp> = {
  filtration:   /^filtres?-|^filtre-/,
  freinage:     /plaquettes-de-frein|disques-de-frein|etrier-de-frein/,
  distribution: /courroie-de-distribution|composants-et-courroie/,
  amortisseurs: /amortisseur/,
};
const TEST_A: Array<[string, number]> = [
  ['DR860EY', 108006], ['GZ029MP', 105905], ['AD591BQ', 26848], ['CQ012PC', 8684], ['GS627GS', 19977],
];

async function pickCategory(fam: RegExp): Promise<{ slug: string; id: number } | null> {
  const cats = await prisma.category.findMany({ select: { id: true, slug: true } });
  const cand = cats.filter(c => fam.test(c.slug));
  let best: { slug: string; id: number; n: number } | null = null;
  for (const c of cand) {
    const n = await prisma.product.count({ where: { categoryId: c.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] } });
    if (!best || n > best.n) best = { slug: c.slug, id: c.id, n };
  }
  return best && best.n > 0 ? { slug: best.slug, id: best.id } : (cand[0] ? { slug: cand[0].slug, id: cand[0].id } : null);
}

async function main() {
  const results: any = { testA: [], testB: [], testC: null };
  const cats: Record<string, { slug: string; id: number } | null> = {};
  for (const [fam, re] of Object.entries(FAMILIES)) cats[fam] = await pickCategory(re);
  console.log('Catégories sensibles retenues :', Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, v?.slug ?? '∅'])));

  // ── TEST A ────────────────────────────────────────────────────────────────
  for (const [plate, kType] of TEST_A) {
    const lt = (await inferLinkageTargetType(kType).catch(() => 'P')) as LinkageTargetType;
    const det = await getVehicleDetails(kType).catch(() => null);
    const eng = det?.engineCode?.match(/\d{3}/)?.[0];
    for (const fam of Object.keys(FAMILIES)) {
      const cat = cats[fam]; if (!cat) continue;
      const { nodeIds } = await resolveNodeIds(kType, cat.slug);
      const artRes = await raw(`A:getArticles:${plate}:kt${kType}:${fam}:${cat.slug}`, bodyGetArticles(kType, nodeIds, lt, 1000));
      const arts = toLib(artRes?.articles ?? []);
      const oemUn = buildOemSet(arts);                                   // SANS blocklist (=/search/results)
      const oemGa = buildOemSet(arts, { excludeSubcomponentOems: true }); // AVEC blocklist (=/category/products)
      const artNumSet = new Set(arts.map(a => normalize(a.articleNumber)));
      const refToDescs = new Map<string, Set<string>>();
      for (const a of arts) { if (!a.genericArticleDescription) continue; for (const o of a.oemNumbers) { const n = normalize(o.articleNumber); (refToDescs.get(n) ?? refToDescs.set(n, new Set()).get(n)!).add(a.genericArticleDescription); } }

      const stock = await prisma.product.findMany({ where: { categoryId: cat.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
      const shownUngated = stock.filter(p => matchAndScoreOemSet(p, oemUn, eng) >= 1);

      // Confronter chaque produit affiché SANS gate au linkage réel + simuler le gate.
      let provenFP = 0, gateWouldHide = 0, blocklistWouldHide = 0, strong = 0, linked = 0, ambiguous = 0;
      const fpExamples: any[] = [];
      for (const p of shownUngated) {
        const matchedUn = [...new Set(getRefs(p).map(normalize).filter(n => oemUn.has(n)))];
        const viaArticle = matchedUn.some(n => artNumSet.has(n));
        if (viaArticle) { strong++; continue; } // match via son propre n° d'article → fort (non-FP)
        const art = p.sku ?? p.code ?? '';
        const here = await linkage(art, kType, lt, `A:lk:${p.id}:kt${kType}`);
        if (here > 0) { linked++; continue; }
        const global = await linkage(art, undefined, lt, `A:lkG:${p.id}`);
        if (global <= 0) { ambiguous++; continue; } // sku inconnu TecDoc → non prouvable
        provenFP++;
        // le gate/​blocklist l'aurait-il masqué ?
        const scoreGa = matchAndScoreOemSet(p, oemGa, eng);
        if (scoreGa < 1) { blocklistWouldHide++; }
        else {
          const matched = [...new Set(getRefs(p).map(normalize).filter(n => oemGa.has(n)))];
          const descs = [...new Set(matched.flatMap(r => [...(refToDescs.get(r) ?? [])]))];
          if (matched.length >= 1 && matched.length <= 2 && !matched.some(n => artNumSet.has(n)) && !sharePartType(p.title, descs)) gateWouldHide++;
        }
        if (fpExamples.length < 3) fpExamples.push({ id: p.id, sku: p.sku, title: p.title.slice(0, 38), matchedRefs: matchedUn.slice(0, 3), here, global, source: [...new Set(matchedUn.flatMap(r => [...(refToDescs.get(r) ?? [])]))].slice(0, 2) });
      }
      const row = { plate, kType, engine: det?.engineCode ?? '—', family: fam, slug: cat.slug, nodeIds, lt, articles: arts.length, totalTecDoc: artRes?.totalMatchingArticles, stock: stock.length, shownUngated: shownUngated.length, strong, linked, provenFP, ambiguous, gateWouldHide, blocklistWouldHide, fpNeutralisedByFixes: gateWouldHide + blocklistWouldHide, fpExamples };
      results.testA.push(row);
      console.log(`A ${plate}/kt${kType} [${fam}/${cat.slug}] art=${arts.length}/${artRes?.totalMatchingArticles} stock=${stock.length} sansGate=${shownUngated.length} (fort=${strong} lié=${linked} FP=${provenFP} amb=${ambiguous}) → FP neutralisés par fixes=${gateWouldHide + blocklistWouldHide}`);
    }
  }

  // ── TEST B : sanity kTypes ──────────────────────────────────────────────────
  for (const kType of [992, 733, 2481, 5853]) {
    const r = await raw(`B:getVehicleIdsByKTypeNumber:${kType}`, bodyVehicleByKType(kType));
    // structure variable selon Pegasus → on tente plusieurs chemins
    const arr = r?.data?.array ?? r?.matchingVehicles?.array ?? r?.vehicles ?? r?.data ?? null;
    let carName = '';
    try { const first = Array.isArray(arr) ? arr[0] : (arr?.array?.[0] ?? null); carName = first?.carName ?? first?.description ?? JSON.stringify(first ?? r).slice(0, 120); } catch { carName = JSON.stringify(r).slice(0, 120); }
    // repli getVehicleDetails (getLinkageTargets) si la 1re méthode ne renvoie rien d'exploitable
    let detName = '';
    const d = await getVehicleDetails(kType).catch(() => null);
    if (d) detName = [d.mfrName, d.vehicleModelSeriesName, d.description].filter(Boolean).join(' ');
    results.testB.push({ kType, viaGetVehicleIdsByKType: carName || null, viaGetLinkageTargets: detName || null });
    console.log(`B kt${kType} → getVehicleIdsByKTypeNumber="${(carName || '∅').slice(0, 60)}" | getLinkageTargets="${detName.slice(0, 60)}"`);
  }

  // ── TEST C : couverture LCV (Trafic III 105905) ─────────────────────────────
  const cKt = 105905; const cCat = cats['freinage'] ?? cats['filtration'];
  if (cCat) {
    const { nodeIds } = await resolveNodeIds(cKt, cCat.slug);
    const counts: Record<string, number | undefined> = {};
    for (const lt of ['V', 'P', 'L'] as const) { const r = await raw(`C:${cKt}:${cCat.slug}:${lt}`, bodyGetArticles(cKt, nodeIds, lt, 0)); counts[lt] = r?.totalMatchingArticles; }
    results.testC = { kType: cKt, slug: cCat.slug, nodeIds, counts };
    console.log(`C Trafic kt${cKt} [${cCat.slug}] counts: V=${counts.V} P=${counts.P} L=${counts.L}`);
  }

  fs.writeFileSync(path.join(__dirname, '.audit-raw.json'), JSON.stringify({ generatedAt: new Date().toISOString(), captures }, null, 2));
  fs.writeFileSync(path.join(__dirname, 'part4-results.json'), JSON.stringify(results, null, 2));
  console.log(`\n✓ ${captures.length} paires request/response → scripts/audit/.audit-raw.json`);
  console.log(`✓ résultats structurés → scripts/audit/part4-results.json`);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
