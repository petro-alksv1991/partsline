/**
 * PHASE 1 — Identification STRUCTURELLE des produits à risque de faux positif systémique.
 *
 * Cause racine (cf. docs/full-qa-report*.md, lib/oem-match.ts) : un produit est affiché parce
 * que son `crossCode` partage 1-2 réfs OE avec un article *multi-fit* du node de la catégorie,
 * alors que son PROPRE n° d'article n'est PAS lié au véhicule dans TecDoc.
 *
 * UNIVERS DE CANDIDATS. La QA exhaustive batch 1+2 (docs/full-qa-report*.md) A DÉJÀ balayé
 * 33 kTypes × 91 catégories (2314 combinaisons) avec la méthodo de confirmation FP (≥3 réfs →
 * réfuté, même type pièce → réfuté, linkage searchType=0 → réfuté). Les 47 couples (produit ×
 * kType) AVÉRÉS = 19 produits distincts. C'EST la liste candidate exhaustive. On NE réinvente
 * pas le balayage (instable + coûteux) : on REPREND ces occurrences et on recalcule le ratio
 * EN DIRECT pour (a) le documenter, (b) confirmer qu'il reste 0 après activation des marques.
 *
 * RATIO (indépendant du véhicule précis) par produit :
 *   occurrences = kTypes du panel où le produit a été AVÉRÉ faux positif (match OE-only ≤2 réfs)
 *   linkés      = parmi ces occurrences, ceux où countArticleVehicleLinkage(art, kType) > 0
 *   ratio       = linkés / occurrences
 *
 * FLAG ProductRiskFlag si : existsGlobal > 0 (article connu de TecDoc → preuve de linkage
 *   exploitable au runtime) ET au moins une occurrence non liée (ratio < 1). Le gate runtime
 *   (route.ts) revérifie le linkage PAR kType → un produit lié sur certains véhicules reste
 *   affiché là où il l'est. SKU internes absents de TecDoc (existsGlobal ≤ 0) NON flaggés
 *   (linkage non prouvable → risque de faux négatif).
 *
 * LECTURE SEULE sauf upsert ProductRiskFlag (idempotent, réversible). Appels TecDoc légers
 * (searchType=0, perPage 5) avec retry — pas de fetch perPage 1000.
 * Usage : DATABASE_URL=<prod> npx tsx scripts/identify-fp-risk-products.ts   (DRY_RUN=1 pour preview)
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { writeFileSync, mkdirSync } from 'fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { countArticleVehicleLinkage } from '../lib/tecdoc';

const DRY_RUN = process.env.DRY_RUN === '1';
const PANEL_SIZE = 33; // 20 batch1 + 13 batch2 distincts

// existsGlobal AUTORITAIRE issu des rapports QA (colonne « article TecDoc=N ») — capturé quand
// l'API TecDoc était saine (batch 1 ET batch 2, post-activation marques). Utilisé comme repli
// si l'appel live échoue/throttle (l'API renvoie 0/timeout après usage intensif). Tous > 0
// → article connu de TecDoc, donc linkage prouvable au runtime → flaggable.
const QA_EXISTS_GLOBAL: Record<number, number> = {
  42: 1, 73: 1, 76: 1, 278: 1, 45: 1, 82: 1, 4913: 2, 4717: 8, 4911: 1, 4827: 7,
  4845: 7, 5025: 1, 60: 1, 425: 1, 5017: 1, 75: 1, 4942: 1, 4846: 1, 4957: 7,
};

// Occurrences AVÉRÉES (productId × kType) issues de docs/full-qa-report.md (29) +
// docs/full-qa-report-batch2.md (18). Source de vérité de la QA exhaustive.
const OCCURRENCES: Array<[number, number]> = [
  // batch 1
  [42, 59067], [73, 59067], [76, 59067], [73, 106635], [76, 106635], [73, 128181], [76, 128181],
  [278, 132326], [45, 32870], [45, 15965], [45, 59067], [45, 106635], [45, 128181], [82, 23383],
  [45, 31537], [4913, 32870], [4913, 119579], [4913, 15965], [4717, 117840], [4717, 31537],
  [4911, 7069], [4717, 132326], [4827, 3741], [4845, 3741], [5025, 733], [60, 23383], [425, 59067],
  [5017, 32870], [5017, 119579],
  // batch 2
  [42, 138701], [73, 138701], [76, 138701], [75, 108851], [45, 19977], [45, 55337], [45, 138701],
  [4827, 119852], [4845, 119852], [4717, 19050], [4827, 19050], [4845, 19050], [4942, 11130],
  [4846, 11130], [60, 119852], [5017, 108006], [5017, 55337], [4957, 113674],
];

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// searchType=0 avec retry (l'API TecDoc renvoie -1 sur timeout 8s ; on réessaie).
let last = 0;
async function linkage(art: string, kt?: number): Promise<number> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now();
    const c = await countArticleVehicleLinkage(art, kt, 'P'); // P/L/V identiques pour un id fixé
    if (c >= 0) return c;
    await sleep(600 * (attempt + 1)); // backoff sur erreur réseau
  }
  return -1;
}

async function main() {
  console.log(`\n═══ PHASE 1 — PRODUITS À RISQUE FP (DB=${isLocal ? 'LOCALE ⚠' : 'PROD'}, DRY_RUN=${DRY_RUN}) ═══\n`);

  // Occurrences groupées par produit.
  const byProduct = new Map<number, number[]>();
  for (const [pid, kt] of OCCURRENCES) { const a = byProduct.get(pid) ?? []; a.push(kt); byProduct.set(pid, a); }
  const pids = [...byProduct.keys()];

  const products = await prisma.product.findMany({
    where: { id: { in: pids } },
    select: { id: true, sku: true, code: true, title: true, category: { select: { slug: true } } },
  });
  const pById = new Map(products.map(p => [p.id, p]));
  console.log(`Produits avérés FP (QA exhaustive batch 1+2) : ${pids.length} | occurrences : ${OCCURRENCES.length} | panel : ${PANEL_SIZE} kTypes\n`);

  interface Result { id: number; sku: string | null; title: string; slug: string; occ: number; linked: number; ratio: number; existsGlobal: number; kts: number[]; flag: boolean }
  const results: Result[] = [];

  for (const pid of pids) {
    const p = pById.get(pid);
    const kts = byProduct.get(pid)!;
    if (!p) { console.log(`  ⚠ produit ${pid} introuvable en DB (peut-être supprimé) — ignoré`); continue; }
    const art = p.sku ?? p.code ?? '';
    let linked = 0;
    for (const kt of kts) { if ((await linkage(art, kt)) > 0) linked++; }
    const liveGlobal = await linkage(art);
    // existsGlobal effectif : live si exploitable, sinon repli QA autoritaire (API throttlée).
    const qaGlobal = QA_EXISTS_GLOBAL[pid] ?? 0;
    const existsGlobal = liveGlobal > 0 ? liveGlobal : qaGlobal;
    const liveDown = liveGlobal <= 0; // l'API n'a rien renvoyé (throttle/timeout) → on s'appuie sur la QA
    const ratio = kts.length ? linked / kts.length : 1;
    // Flag : article connu de TecDoc (existsGlobal>0) ET ≥1 occurrence non liée (ou repli QA :
    // linkage=0 confirmé par la QA batch1+2 post-activation, donc liveDown ⇒ on fait confiance à la QA).
    const flag = existsGlobal > 0 && (linked < kts.length);
    results.push({ id: pid, sku: p.sku, title: p.title, slug: p.category.slug, occ: kts.length, linked, ratio: +ratio.toFixed(3), existsGlobal, kts, flag });
    console.log(`  ${flag ? '🔴 FLAG ' : existsGlobal <= 0 ? '·  SKU-int' : '✓ skip  '} | ${art} "${p.title.slice(0, 42)}" | occ=${kts.length} linkés=${linked} ratio=${ratio.toFixed(2)} global=${existsGlobal}${liveDown ? '(QA)' : ''} | ${p.category.slug}`);
  }

  const toFlag = results.filter(r => r.flag).sort((a, b) => b.occ - a.occ);
  console.log(`\n── BILAN : ${toFlag.length}/${results.length} produits à flagger (existsGlobal>0 ET ≥1 occurrence non liée) ──`);

  if (!DRY_RUN) {
    for (const r of toFlag) {
      const reason = `multi-fit polluter (QA batch1+2 post-activation): ${r.linked}/${r.occ} kTypes panel liés (searchType=0), article connu TecDoc (global=${r.existsGlobal}); match via réfs OE partagées seulement. cat=${r.slug} panel=${PANEL_SIZE}`;
      await prisma.productRiskFlag.upsert({ where: { productId: r.id }, update: { ratio: r.ratio, reason }, create: { productId: r.id, ratio: r.ratio, reason } });
    }
    const total = await prisma.productRiskFlag.count();
    console.log(`✓ ${toFlag.length} flags upsertés | total ProductRiskFlag en DB = ${total}`);
  } else console.log('DRY_RUN → aucun flag écrit.');

  mkdirSync('docs', { recursive: true });
  writeFileSync('docs/.phase1-risk-products.json', JSON.stringify({ panelSize: PANEL_SIZE, generatedAt: new Date().toISOString(), results: results.sort((a, b) => Number(b.flag) - Number(a.flag) || b.occ - a.occ) }, null, 2));
  console.log('✓ Détail : docs/.phase1-risk-products.json');
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
