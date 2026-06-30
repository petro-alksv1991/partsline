/**
 * PHASE 3 — Validation du correctif structurel anti-faux-positifs (gate « preuve de linkage »).
 *
 * A) 47 couples AVÉRÉS (QA batch 1+2) — décision du gate SANS les ProductKtypeOverride manuels :
 *    produit flaggé ProductRiskFlag ET countArticleVehicleLinkage(art, kType)=0 → le gate LE
 *    MASQUE. Doit valoir pour les 47 (sinon régression). Léger (searchType=0, retry).
 * B) ABSENCE DE FAUX NÉGATIF : le gate ne touche QUE les produits flaggés. On vérifie qu'un
 *    échantillon de produits OE-matchés LÉGITIMES (réfutés par la QA : article lié au véhicule)
 *    n'est PAS flaggé → jamais masqué. + le set flaggé ne contient aucun produit hors des 19.
 * C) kTypes NON testés (5-8 nouveaux, hors panel) : simulation route complète (avec gate, sans
 *    overrides) sur les catégories FP-prone → tout produit flaggé qui matche est MASQUÉ par le
 *    gate, sans qu'on ait eu besoin de le tester explicitement (= correction à la racine).
 * D) PERF : latence moyenne d'un appel countArticleVehicleLinkage (coût ajouté par produit flaggé).
 *
 * LECTURE SEULE. Usage : DATABASE_URL=<prod> npx tsx scripts/validate-structural-fp-fix.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import {
  getArticlesByVehicle, inferLinkageTargetType, getVehicleDetails, countArticleVehicleLinkage,
  DEFAULT_TECDOC_PARAMS, type LinkageTargetType, type TecDocArticle,
} from '../lib/tecdoc';
import { resolveNodeIds, resolveNodeIdsDynamic, cacheSegmentNodeIds } from '../lib/category-match';
import { buildOemSet, matchAndScoreOemSet, normalize, getRefs } from '../lib/oem-match';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

let last = 0;
async function throttle() { const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); }
async function linkage(art: string, kt?: number): Promise<number> {
  for (let i = 0; i < 4; i++) { await throttle(); const c = await countArticleVehicleLinkage(art, kt, 'P'); if (c >= 0) return c; await sleep(600 * (i + 1)); }
  return -1;
}
// getArticlesByVehicle avec retry (l'API renvoie [] sur timeout → on réessaie si stock attendu).
async function fetchArticlesRetry(kt: number, nodeIds: number[] | undefined, linkageT: LinkageTargetType | undefined): Promise<TecDocArticle[]> {
  for (let i = 0; i < 3; i++) {
    await throttle();
    const r = await getArticlesByVehicle({ kTypeNumber: kt, assemblyGroupNodeIds: nodeIds && nodeIds.length ? nodeIds : undefined, ...(linkageT ? { linkageTargetType: linkageT } : {}), fields: 'oem', ...DEFAULT_TECDOC_PARAMS, page: 1, perPage: 1000 }).catch(() => null);
    if (r && r.articles.length > 0) return r.articles;
    await sleep(500 * (i + 1));
  }
  return [];
}

const OCCURRENCES: Array<[number, number]> = [
  [42, 59067], [73, 59067], [76, 59067], [73, 106635], [76, 106635], [73, 128181], [76, 128181],
  [278, 132326], [45, 32870], [45, 15965], [45, 59067], [45, 106635], [45, 128181], [82, 23383],
  [45, 31537], [4913, 32870], [4913, 119579], [4913, 15965], [4717, 117840], [4717, 31537],
  [4911, 7069], [4717, 132326], [4827, 3741], [4845, 3741], [5025, 733], [60, 23383], [425, 59067],
  [5017, 32870], [5017, 119579],
  [42, 138701], [73, 138701], [76, 138701], [75, 108851], [45, 19977], [45, 55337], [45, 138701],
  [4827, 119852], [4845, 119852], [4717, 19050], [4827, 19050], [4845, 19050], [4942, 11130],
  [4846, 11130], [60, 119852], [5017, 108006], [5017, 55337], [4957, 113674],
];
// kTypes nouveaux (hors panel batch 1+2) — cache prod / segments variés.
const NEW_KTYPES = [21487, 100942, 13720, 35103, 102643, 9099];
const FP_CATS = ['bras-de-suspension-et-composants-associs', 'composants-de-direction', 'barre-stabilisatrice-et-composants-associs', 'joints-rotule-et-composants-associs', 'cardan', 'culbuteur', 'kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension'];

async function main() {
  console.log(`\n═══ PHASE 3 — VALIDATION CORRECTIF STRUCTUREL (DB=${isLocal ? 'LOCALE ⚠' : 'PROD'}) ═══\n`);
  let fail = 0;

  const flags = await prisma.productRiskFlag.findMany({ select: { productId: true } });
  const flaggedSet = new Set(flags.map(f => f.productId));
  console.log(`ProductRiskFlag en DB : ${flaggedSet.size} produits → [${[...flaggedSet].sort((a, b) => a - b).join(', ')}]\n`);

  const allPids = [...new Set(OCCURRENCES.map(o => o[0]))];
  const prods = await prisma.product.findMany({ where: { id: { in: allPids } }, select: { id: true, sku: true, code: true, title: true } });
  const pById = new Map(prods.map(p => [p.id, p]));

  // ── A) 47 couples : gate masque (flaggé + linkage 0), sans override ──
  console.log('── A) 47 couples avérés — décision du gate (flaggé ET linkage=0 → masqué), SANS overrides ──');
  const perfSamples: number[] = [];
  let aOk = 0;
  for (const [pid, kt] of OCCURRENCES) {
    const p = pById.get(pid); if (!p) { console.log(`  ✗ produit ${pid} absent DB`); fail++; continue; }
    const art = p.sku ?? p.code ?? '';
    const isFlagged = flaggedSet.has(pid);
    const t0 = Date.now();
    const link = await linkage(art, kt);
    perfSamples.push(Date.now() - t0);
    const hidden = isFlagged && link === 0;
    if (hidden) aOk++; else { fail++; console.log(`  ✗ ${art} × ${kt} : flaggé=${isFlagged} linkage=${link} → NON masqué`); }
  }
  console.log(`  → ${aOk}/${OCCURRENCES.length} couples masqués par le gate ${aOk === OCCURRENCES.length ? '✓' : '✗'}\n`);

  // ── B) Absence de faux négatif ──
  console.log('── B) Absence de faux négatif ──');
  // B1 : aucun produit flaggé hors des 19 avérés.
  const extra = [...flaggedSet].filter(id => !allPids.includes(id));
  console.log(`  B1 flaggés hors des 19 avérés : ${extra.length} ${extra.length === 0 ? '✓' : `✗ [${extra.join(',')}]`}`); if (extra.length) fail++;
  // B2 : un produit OE-matché LÉGITIME (article réellement lié) n'est PAS flaggé → jamais masqué.
  //      Échantillon : INA 530069931 (réfuté par la QA car lié VW), recherché en DB.
  const legit = await prisma.product.findMany({ where: { crossCode: { contains: '530069931' } }, select: { id: true, sku: true, code: true, title: true } });
  if (legit.length === 0) console.log('  B2 produit témoin INA 530069931 absent du stock — contrôle ignoré');
  for (const p of legit) {
    const flagged = flaggedSet.has(p.id);
    const lk = await linkage(p.sku ?? p.code ?? '', 59067); // Golf VII, où il était réfuté (lié)
    console.log(`  B2 témoin ${p.sku ?? p.code} (${p.id}) : flaggé=${flagged} | lié Golf59067=${lk} → ${!flagged ? 'jamais touché par le gate ✓' : (lk > 0 ? 'flaggé mais lié → gate l\'affiche ✓' : '⚠ flaggé ET non lié')}`);
    if (flagged && lk === 0) fail++;
  }
  console.log('');

  // ── C) kTypes NON testés : simulation route complète (gate, sans override) ──
  console.log(`── C) kTypes NON testés (${NEW_KTYPES.join(', ')}) — le gate bloque les FP sans test explicite ──`);
  const cats = await prisma.category.findMany({ where: { slug: { in: FP_CATS } }, select: { id: true, slug: true } });
  const stockByCat = new Map<string, Array<{ id: number; sku: string | null; code: string | null; crossCode: string | null; title: string }>>();
  for (const c of cats) {
    const s = await prisma.product.findMany({ where: { categoryId: c.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
    stockByCat.set(c.slug, s);
  }
  let cHidden = 0, cShownLinked = 0, cCombos = 0;
  for (const kt of NEW_KTYPES) {
    const details = await getVehicleDetails(kt).catch(() => null);
    const enginePrefix = details?.engineCode?.match(/\d{3}/)?.[0];
    const linkageT = await inferLinkageTargetType(kt).catch(() => 'P' as LinkageTargetType);
    for (const slug of FP_CATS) {
      const stock = stockByCat.get(slug) ?? []; if (stock.length === 0) continue;
      const { nodeIds: frozen } = await resolveNodeIds(kt, slug);
      let used = frozen;
      let articles = await fetchArticlesRetry(kt, frozen, undefined);
      if (articles.length === 0) {
        const dyn = await resolveNodeIdsDynamic(kt, slug, linkageT).catch(() => null);
        if (dyn && dyn.nodeIds.length && JSON.stringify([...dyn.nodeIds].sort()) !== JSON.stringify([...used].sort())) {
          const re = await fetchArticlesRetry(kt, dyn.nodeIds, linkageT);
          if (re.length) { articles = re; used = dyn.nodeIds; cacheSegmentNodeIds(kt, slug, dyn.nodeIds); }
        }
      }
      if (articles.length === 0) continue;
      cCombos++;
      const oemSet = buildOemSet(articles);
      const articleNumberSet = new Set(articles.map(a => normalize(a.articleNumber)));
      const matched = stock.map(p => ({ p, score: matchAndScoreOemSet(p, oemSet, enginePrefix) })).filter(x => x.score === 1);
      for (const { p } of matched) {
        if (!flaggedSet.has(p.id)) continue;
        const refs = [...new Set(getRefs(p).map(normalize).filter(n => oemSet.has(n)))];
        if (refs.length === 0 || refs.length > 2 || refs.some(n => articleNumberSet.has(n))) continue; // pas un candidat gate
        const lk = await linkage(p.sku ?? p.code ?? '', kt);
        if (lk === 0) { cHidden++; console.log(`  🔴 ${slug} kType ${kt} : ${p.sku ?? p.code} flaggé+non lié → MASQUÉ par le gate (FP bloqué sans test explicite)`); }
        else if (lk > 0) { cShownLinked++; console.log(`  ✓ ${slug} kType ${kt} : ${p.sku ?? p.code} flaggé MAIS lié (${lk}) → affiché (pas un FP ici)`); }
      }
    }
  }
  console.log(`  → ${cCombos} combos routés sur nouveaux kTypes | FP flaggés bloqués par le gate : ${cHidden} | flaggés réellement liés (affichés) : ${cShownLinked}\n`);

  // ── D) Perf ──
  const avg = perfSamples.length ? Math.round(perfSamples.reduce((a, b) => a + b, 0) / perfSamples.length) : 0;
  const sorted = [...perfSamples].sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? 0, p90 = sorted[Math.floor(sorted.length * 0.9)] ?? 0;
  console.log('── D) Perf du gate (1 appel searchType=0 par produit flaggé candidat) ──');
  console.log(`  latence appel linkage : moy=${avg}ms p50=${p50}ms p90=${p90}ms (n=${perfSamples.length}, retry inclus)`);
  console.log(`  Impact requête catégorie : 0ms si aucun produit flaggé (99% des catégories) ; sinon ~${avg}ms × (#flaggés matchés, en parallèle)\n`);

  console.log(`═══ ${fail === 0 ? 'VALIDATION OK ✓' : `${fail} ÉCHEC(S) ✗`} ═══`);
  await prisma.$disconnect();
  process.exit(fail === 0 ? 0 : 1);
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
