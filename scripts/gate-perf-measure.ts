/**
 * Gate universel — MESURE PERF avant/après. Pour 91 catégories × 10 kTypes : combien de produits
 * déclenchent le check (candidats gate) AVANT (∩ ProductRiskFlag, 19) vs APRÈS (tous). Latence
 * réelle par appel countArticleVehicleLinkage (p50/p90/p99) sur un échantillon. LECTURE SEULE.
 * Usage : DATABASE_URL=<prod> npx tsx scripts/gate-perf-measure.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { writeFileSync } from 'fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getArticlesByVehicle, getVehicleDetails, inferLinkageTargetType, countArticleVehicleLinkage, DEFAULT_TECDOC_PARAMS, type LinkageTargetType, type TecDocArticle } from '../lib/tecdoc';
import { resolveNodeIds, resolveNodeIdsDynamic, cacheSegmentNodeIds } from '../lib/category-match';
import { buildOemSet, matchAndScoreOemSet, getRefs, normalize } from '../lib/oem-match';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let last = 0; async function throttle() { const w = 300 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); }
const UNIVERSAL = new Set(['lubrifiants', 'nettoyant-et-absorbant', 'pneus-jantes-et-accessoires', 'lubrifiants-moteurs', 'nettoyant-frein', 'adblue', 'nettoyant-plastique']);
const PANEL10 = [32870, 59067, 106635, 15644, 23383, 20418, 119852, 7069, 108006, 138701];

const artCache = new Map<string, TecDocArticle[]>();
async function fetchNode(kt: number, nodeIds: number[] | undefined, lt: LinkageTargetType | undefined): Promise<TecDocArticle[]> {
  const k = `${kt}|${lt ?? 'P'}|${nodeIds && nodeIds.length ? [...nodeIds].sort().join(',') : 'ALL'}`;
  if (artCache.has(k)) return artCache.get(k)!;
  await throttle();
  const r = await getArticlesByVehicle({ kTypeNumber: kt, assemblyGroupNodeIds: nodeIds && nodeIds.length ? nodeIds : undefined, ...(lt ? { linkageTargetType: lt } : {}), fields: 'oem', ...DEFAULT_TECDOC_PARAMS, page: 1, perPage: 1000 }).catch(() => ({ articles: [] as TecDocArticle[], totalMatchingArticles: 0 }));
  artCache.set(k, r.articles); return r.articles;
}

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE' : 'PROD'} | mesure perf gate universel\n`);
  const flagged = new Set((await prisma.productRiskFlag.findMany({ select: { productId: true } })).map(f => f.productId));
  const cats = await prisma.category.findMany({ select: { id: true, slug: true } });
  const stockByCat = new Map<number, any[]>();
  for (const c of cats) {
    if (UNIVERSAL.has(c.slug)) continue;
    const s = await prisma.product.findMany({ where: { categoryId: c.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
    if (s.length) stockByCat.set(c.id, s);
  }
  const testCats = cats.filter(c => stockByCat.has(c.id));
  console.log(`Catégories testables : ${testCats.length} | kTypes : ${PANEL10.length} | flaggés (avant) : ${flagged.size}\n`);

  const eng = new Map<number, string | undefined>(); const ltype = new Map<number, LinkageTargetType>();
  for (const kt of PANEL10) { await throttle(); const d = await getVehicleDetails(kt).catch(() => null); eng.set(kt, d?.engineCode?.match(/\d{3}/)?.[0]); await throttle(); ltype.set(kt, await inferLinkageTargetType(kt).catch(() => 'P' as LinkageTargetType)); }

  const perReqAfter: number[] = []; const perReqBefore: number[] = [];
  const candidatePairs: Array<{ pid: number; kt: number; art: string }> = [];
  let done = 0;
  for (const cat of testCats) {
    const stock = stockByCat.get(cat.id)!;
    for (const kt of PANEL10) {
      done++;
      const { nodeIds: frozen } = await resolveNodeIds(kt, cat.slug);
      let used = frozen; let articles = await fetchNode(kt, frozen, undefined);
      if (articles.length === 0 && stock.length > 0) { const dyn = await resolveNodeIdsDynamic(kt, cat.slug, ltype.get(kt)!).catch(() => null); if (dyn && dyn.nodeIds.length && JSON.stringify([...dyn.nodeIds].sort()) !== JSON.stringify([...used].sort())) { const re = await fetchNode(kt, dyn.nodeIds, ltype.get(kt)!); if (re.length) { articles = re; used = dyn.nodeIds; cacheSegmentNodeIds(kt, cat.slug, dyn.nodeIds); } } }
      if (articles.length === 0) { perReqAfter.push(0); perReqBefore.push(0); continue; }
      const oemSet = buildOemSet(articles); const artNumSet = new Set(articles.map(a => normalize(a.articleNumber)));
      const cands = stock.filter(p => {
        if (matchAndScoreOemSet(p, oemSet, eng.get(kt)) !== 1) return false;
        const m = [...new Set(getRefs(p).map(normalize).filter(n => oemSet.has(n)))];
        if (m.length === 0 || m.length > 2) return false;
        return !m.some(n => artNumSet.has(n));
      });
      perReqAfter.push(cands.length);
      perReqBefore.push(cands.filter(p => flagged.has(p.id)).length);
      for (const p of cands.slice(0, 2)) candidatePairs.push({ pid: p.id, kt, art: p.sku ?? p.code ?? '' });
      if (done % 100 === 0) process.stdout.write(`  …${done}/${testCats.length * PANEL10.length}\n`);
    }
  }

  const pct = (a: number[], q: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0; };
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  console.log('\n── CANDIDATS PAR REQUÊTE (catégorie×kType) ──');
  console.log(`  requêtes mesurées : ${perReqAfter.length}`);
  console.log(`  AVANT (∩ ProductRiskFlag) : total=${sum(perReqBefore)} | max=${Math.max(...perReqBefore)} | p50=${pct(perReqBefore, .5)} p90=${pct(perReqBefore, .9)} p99=${pct(perReqBefore, .99)}`);
  console.log(`  APRÈS (universel)         : total=${sum(perReqAfter)} | max=${Math.max(...perReqAfter)} | p50=${pct(perReqAfter, .5)} p90=${pct(perReqAfter, .9)} p99=${pct(perReqAfter, .99)}`);
  console.log(`  requêtes avec >50 candidats : ${perReqAfter.filter(n => n > 50).length} | avec ≥1 : ${perReqAfter.filter(n => n > 0).length}`);

  // Latence réelle par appel linkage (échantillon).
  const sample = candidatePairs.slice(0, 40);
  const lat: number[] = [];
  for (const s of sample) { const t = Date.now(); await throttle(); await countArticleVehicleLinkage(s.art, s.kt, 'P'); lat.push(Date.now() - t); }
  console.log('\n── LATENCE APPEL countArticleVehicleLinkage (échantillon) ──');
  console.log(`  n=${lat.length} | p50=${pct(lat, .5)}ms p90=${pct(lat, .9)}ms p99=${pct(lat, .99)}ms | moy=${Math.round(sum(lat) / (lat.length || 1))}ms`);
  console.log(`  Latence ajoutée/requête (appels en parallèle Promise.all) ≈ p90 d'UN appel ≈ ${pct(lat, .9)}ms (indépendant du nb de candidats, hors saturation).`);

  writeFileSync('docs/.gate-perf.json', JSON.stringify({ before: { total: sum(perReqBefore), max: Math.max(...perReqBefore) }, after: { total: sum(perReqAfter), max: Math.max(...perReqAfter), over50: perReqAfter.filter(n => n > 50).length }, latency: { p50: pct(lat, .5), p90: pct(lat, .9), p99: pct(lat, .99) } }, null, 2));
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
