/**
 * Diagnostic : produit SKU 183929 (tambour FEBI) catégorisé dans « disques-de-frein »,
 * vs vrais disques avant Doblo (kType 119852). Lecture seule — aucune modif DB.
 * Usage : DATABASE_URL=<prod> npx tsx scripts/diag-tambour-183929.ts
 *
 * Étendu 2026-06-30 : recensement de TOUS les produits « tambour »/« drum » mal classés
 * (étape 1 du chantier création catégorie tambour-de-frein).
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getAssemblyGroupFacets, getVehicleDetails, inferLinkageTargetType, getArticlesByVehicle, DEFAULT_TECDOC_PARAMS, type LinkageTargetType } from '../lib/tecdoc';
import { buildOemSet, matchAndScoreOemSet, getRefs, normalize } from '../lib/oem-match';
import { resolveNodeIds } from '../lib/category-match';

const KT = 119852;                 // Fiat Doblo Cargo 263_
const TAMBOUR = '183929';          // FEBI — tambour présumé
const DISC_REFS = ['14075', '40999']; // FEBI — vrais disques avant présumés (TecDoc)
const FIAT_REFS = ['60810025', '7569600', '7769850', '60814839', '51903659', '7763353', '51816526', '52015297', '51860868'];

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const EP = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '') + '/services/TecdocToCatDLB.jsonEndpoint';

// searchType 0 = n° d'article ; 1 = OE. Renvoie total + groupe (genericArticleDescription).
async function search(q: string, searchType: 0 | 1, kt?: number) {
  await sleep(320);
  const body: Record<string, unknown> = { getArticles: { provider: Number(process.env.TECDOC_PROVIDER_ID), articleCountry: 'FR', lang: 'fr', perPage: 10, page: 1, includeOEMNumbers: false, includeGenericArticles: true, searchQuery: q, searchType, searchMatchType: 'exact', ...(kt ? { linkageTargetId: kt, linkageTargetType: 'P' } : {}) } };
  const r = await fetch(EP, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': process.env.TECDOC_API_KEY! }, body: JSON.stringify(body) });
  if (!r.ok) return { total: -1, arts: [] as Array<{ mfr: string; an: string; grp: string }> };
  const j = await r.json() as { totalMatchingArticles?: number; articles?: Array<{ mfrName: string; articleNumber: string; genericArticles?: Array<{ genericArticleDescription?: string }> }> };
  return { total: j.totalMatchingArticles ?? j.articles?.length ?? 0, arts: (j.articles ?? []).map(a => ({ mfr: a.mfrName, an: a.articleNumber, grp: a.genericArticles?.[0]?.genericArticleDescription ?? '?' })) };
}

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE' : 'PROD'} | kType ${KT} (Fiat Doblo)\n`);

  // ── ÉTAPE 1 — Recensement de TOUS les produits « tambour »/« drum » ──
  console.log('═══ ÉTAPE 1. TOUS LES PRODUITS « TAMBOUR »/« DRUM » (toutes catégories) ═══');
  const drums = await prisma.product.findMany({
    where: {
      OR: [
        { title:     { contains: 'tambour', mode: 'insensitive' } },
        { title:     { contains: 'drum',    mode: 'insensitive' } },
        { crossCode: { contains: 'tambour', mode: 'insensitive' } },
        { crossCode: { contains: 'drum',    mode: 'insensitive' } },
      ],
    },
    select: { id: true, sku: true, code: true, title: true, isActive: true, quantityStock: true, quantityStore: true, crossCode: true, category: { select: { id: true, slug: true, name: true } } },
    orderBy: { id: 'asc' },
  });
  console.log(`  ${drums.length} produit(s) trouvé(s) :`);
  for (const p of drums) {
    console.log(`    id=${p.id} sku=${p.sku} cat="${p.category.slug}" actif=${p.isActive} stock=${p.quantityStock}/${p.quantityStore}`);
    console.log(`        "${p.title}"`);
  }
  // Ventilation par catégorie
  const byCat = new Map<string, number>();
  for (const p of drums) byCat.set(p.category.slug, (byCat.get(p.category.slug) ?? 0) + 1);
  console.log(`\n  Ventilation par catégorie : ${[...byCat.entries()].map(([s, n]) => `${s}=${n}`).join(', ')}`);

  // ── ÉTAPE 2 (info) — catégorie disques-de-frein : id, parent, showOnHome, voisins ──
  console.log('\n═══ INFO. CATÉGORIE disques-de-frein + parent + voisins freinage ═══');
  const discCat = await prisma.category.findUnique({
    where: { slug: 'disques-de-frein' },
    select: { id: true, slug: true, name: true, parentId: true, showOnHome: true, sort: true },
  });
  console.log(`  disques-de-frein : ${JSON.stringify(discCat)}`);
  if (discCat?.parentId) {
    const parent = await prisma.category.findUnique({ where: { id: discCat.parentId }, select: { id: true, slug: true, name: true } });
    console.log(`  parent : ${JSON.stringify(parent)}`);
    const siblings = await prisma.category.findMany({
      where: { parentId: discCat.parentId },
      select: { id: true, slug: true, name: true, showOnHome: true, sort: true },
      orderBy: { sort: 'asc' },
    });
    console.log(`  ${siblings.length} sous-catégorie(s) freinage :`);
    for (const s of siblings) console.log(`    id=${s.id} ${s.slug} showOnHome=${s.showOnHome} sort=${s.sort}`);
  }
  const tambourCat = await prisma.category.findUnique({ where: { slug: 'tambour-de-frein' }, select: { id: true } });
  console.log(`  → catégorie tambour-de-frein existe déjà : ${tambourCat ? `OUI (id=${tambourCat.id})` : 'NON'}`);

  // ── A — Produit 183929 en DB ──
  console.log('\n═══ A. PRODUIT 183929 EN DB ═══');
  const prod = await prisma.product.findFirst({
    where:  { OR: [{ sku: TAMBOUR }, { code: TAMBOUR }, { crossCode: { contains: TAMBOUR } }] },
    select: { id: true, sku: true, code: true, title: true, isActive: true, quantityStock: true, quantityStore: true, crossCode: true, category: { select: { slug: true, name: true } } },
  });
  if (prod) {
    console.log(`  id=${prod.id} sku=${prod.sku} "${prod.title}" | actif=${prod.isActive} stock=${prod.quantityStock}/${prod.quantityStore}`);
    console.log(`  catégorie DB : "${prod.category.slug}" (${prod.category.name})`);
    console.log(`  refs (getRefs, 12 premières) : ${getRefs(prod).slice(0, 12).map(normalize).join(', ')}`);
  } else console.log(`  ✗ produit ${TAMBOUR} introuvable en DB`);

  // ── A3 — TecDoc : 183929 quel groupe ? lié au Doblo ? ──
  console.log('\n═══ A3. TECDOC — 183929 (groupe réel + linkage Doblo) ═══');
  const t0 = await search(TAMBOUR, 0);
  console.log(`  searchType=0 "${TAMBOUR}" → ${t0.total} art : ${t0.arts.slice(0, 4).map(a => `${a.mfr}:${a.an} [${a.grp}]`).join(' | ')}`);
  const t0kt = await search(TAMBOUR, 0, KT);
  console.log(`  searchType=0 "${TAMBOUR}" + Doblo ${KT} → ${t0kt.total} ${t0kt.total > 0 ? '✓ LIÉ' : '✗ NON lié'} ${t0kt.arts.slice(0, 2).map(a => `[${a.grp}]`).join(' ')}`);

  // ── B — Le Doblo a-t-il des freins à tambour ? (assembly groups) ──
  console.log('\n═══ B. DOBLO — GROUPES DE FREINAGE (tambour vs disque) ═══');
  const linkage = await inferLinkageTargetType(KT).catch(() => 'P' as LinkageTargetType);
  const details = await getVehicleDetails(KT).catch(() => null);
  console.log(`  ${details?.mfrName} ${details?.description} | ${details?.bodyStyle} | drive=${details?.driveType}`);
  const facets = await getAssemblyGroupFacets(KT, linkage, 'FR', 'fr').catch(() => []);
  const brake = facets.filter(f => /frein|tambour|disque|plaquette|m[âa]choire/i.test(f.assemblyGroupName));
  for (const f of brake) console.log(`    node ${f.assemblyGroupNodeId}  "${f.assemblyGroupName}"  count=${f.count}`);
  const hasDrum = brake.some(f => /tambour|m[âa]choire/i.test(f.assemblyGroupName) && f.count > 0);
  console.log(`  → Doblo a un groupe TAMBOUR/mâchoire avec articles : ${hasDrum ? 'OUI (freins à tambour AR plausibles)' : 'NON visible'}`);

  // ── B2 — Refs OE FIAT liées au Doblo ? ──
  console.log('\n═══ B2. RÉFS OE FIAT (du tambour) LIÉES AU DOBLO ? (searchType=1) ═══');
  let fiatLinked = 0;
  for (const ref of FIAT_REFS) {
    const r = await search(ref, 1, KT);
    if (r.total > 0) fiatLinked++;
    console.log(`  ${ref} → ${r.total > 0 ? '✓ LIÉ' : '✗ non'} (${r.total}) ${r.arts.slice(0, 1).map(a => `[${a.grp}]`).join('')}`);
  }
  console.log(`  → ${fiatLinked}/${FIAT_REFS.length} réfs OE FIAT liées au Doblo`);

  // ── C — Vrais disques avant 14075 / 40999 : stock DB + linkage Doblo ──
  console.log('\n═══ C. DISQUES AVANT FEBI 14075 / 40999 ═══');
  for (const d of DISC_REFS) {
    const inStock = await prisma.product.findMany({
      where:  { OR: [{ sku: d }, { code: d }, { crossCode: { contains: d } }] },
      select: { id: true, sku: true, title: true, isActive: true, quantityStock: true, quantityStore: true, category: { select: { slug: true } } },
    });
    const g0 = await search(d, 0);
    const gkt = await search(d, 0, KT);
    console.log(`  • ${d} : DB stock=${inStock.length ? inStock.map(p => `id${p.id}/${p.category.slug}/actif${p.isActive}/q${p.quantityStock + p.quantityStore}`).join(',') : 'ABSENT'}`);
    console.log(`      TecDoc searchType=0 → ${g0.total} [${g0.arts.slice(0, 2).map(a => `${a.mfr}:${a.an}/${a.grp}`).join(' | ')}] | lié Doblo : ${gkt.total > 0 ? `✓ (${gkt.total})` : '✗'}`);
  }

  // ── C2 — Ce qui s'affiche RÉELLEMENT en « disques-de-frein » pour le Doblo (pipeline route) ──
  console.log('\n═══ C2. CATÉGORIE « disques-de-frein » POUR LE DOBLO (pipeline route) ═══');
  const { nodeIds } = await resolveNodeIds(KT, 'disques-de-frein');
  await sleep(320);
  const res = await getArticlesByVehicle({ kTypeNumber: KT, assemblyGroupNodeIds: nodeIds.length ? nodeIds : undefined, fields: 'oem', ...DEFAULT_TECDOC_PARAMS, page: 1, perPage: 1000 }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));
  const oemSet = buildOemSet(res.articles);
  const enginePrefix = details?.engineCode?.match(/\d{3}/)?.[0];
  const stock = await prisma.product.findMany({
    where:  { category: { slug: 'disques-de-frein' }, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
    select: { id: true, sku: true, code: true, crossCode: true, title: true },
  });
  const overrides = new Map((await prisma.productKtypeOverride.findMany({ where: { kTypeNumber: KT, productId: { in: stock.map(p => p.id) } }, select: { productId: true, status: true } })).map(o => [o.productId, o.status]));
  const shown = stock.filter(p => matchAndScoreOemSet(p, oemSet, enginePrefix) >= 0 && overrides.get(p.id) !== 'incompatible');
  console.log(`  nodeIds disques-de-frein = [${nodeIds.join(',')}] | articles Doblo=${res.totalMatchingArticles} | stock catégorie=${stock.length}`);
  console.log(`  Produits affichés pour le Doblo : ${shown.length ? shown.map(p => `${p.sku} "${p.title.slice(0, 32)}"`).join(' | ') : '∅ (aucun)'}`);
  const tambourInCat = stock.find(p => p.sku === TAMBOUR || p.code === TAMBOUR);
  if (tambourInCat) {
    const sc = matchAndScoreOemSet(tambourInCat, oemSet, enginePrefix);
    console.log(`  → Tambour ${TAMBOUR} dans cette catégorie : score OEM Doblo=${sc} ${sc >= 0 ? '(s\'afficherait via filtre kType)' : '(ne matche PAS le node disque du Doblo)'}`);
  }

  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
