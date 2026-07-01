/**
 * Gate universel — SCAN FAUX NÉGATIFS. Sur le panel, énumère les produits que le gate MASQUERAIT
 * (candidat + here=0 + global>0) et CLASSE chacun via données full (sharePartType texte +
 * genericArticleId attendu de la catégorie) : type DIFFÉRENT → vrai FP ; type IDENTIQUE → FN potentiel.
 * Répond : la généralisation crée-t-elle des faux négatifs (produits légitimes masqués) ?
 * LECTURE SEULE. Usage : DATABASE_URL=<prod> npx tsx scripts/gate-fn-scan.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getArticlesByVehicle, getVehicleDetails, inferLinkageTargetType, countArticleVehicleLinkage, DEFAULT_TECDOC_PARAMS, type LinkageTargetType, type TecDocArticle } from '../lib/tecdoc';
import { resolveNodeIds, resolveNodeIdsDynamic, cacheSegmentNodeIds, normalizeWords } from '../lib/category-match';
import { buildOemSet, matchAndScoreOemSet, getRefs, normalize } from '../lib/oem-match';
import CATEGORY_GENERIC from '../lib/category-generic-articles.json';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let last = 0; async function throttle() { const w = 300 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); }
const GEN: Record<string, number[]> = CATEGORY_GENERIC as any;
const UNIVERSAL = new Set(['lubrifiants', 'nettoyant-et-absorbant', 'pneus-jantes-et-accessoires', 'lubrifiants-moteurs', 'nettoyant-frein', 'adblue', 'nettoyant-plastique']);
const PANEL = [32870, 59067, 106635, 15644, 23383, 20418, 119852, 7069, 108006, 138701];

function sharePartType(title: string, descs: string[]): boolean { if (!descs.length) return false; const tw = new Set(normalizeWords(title).filter(w => w.length >= 4)); return descs.some(d => normalizeWords(d).some(w => w.length >= 4 && tw.has(w))); }
async function linkage(art: string, kt?: number): Promise<number> { for (let i = 0; i < 3; i++) { await throttle(); const c = await countArticleVehicleLinkage(art, kt, 'P'); if (c >= 0) return c; await sleep(500 * (i + 1)); } return -1; }

const artCache = new Map<string, TecDocArticle[]>();
async function fetchN(kt: number, nodes: number[] | undefined, lt: LinkageTargetType | undefined, fields: 'oem' | 'full'): Promise<TecDocArticle[]> {
  const key = `${kt}|${fields}|${nodes && nodes.length ? [...nodes].sort().join(',') : 'ALL'}`;
  const c = artCache.get(key); if (c) return c;
  await throttle();
  const r = await getArticlesByVehicle({ kTypeNumber: kt, assemblyGroupNodeIds: nodes && nodes.length ? nodes : undefined, ...(lt ? { linkageTargetType: lt } : {}), fields, ...DEFAULT_TECDOC_PARAMS, page: 1, perPage: 1000 }).catch(() => ({ articles: [] as TecDocArticle[], totalMatchingArticles: 0 }));
  artCache.set(key, r.articles);
  return r.articles;
}

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE' : 'PROD'} | scan faux négatifs gate universel\n`);
  const cats = await prisma.category.findMany({ select: { id: true, slug: true } });
  const stockByCat = new Map<number, any[]>();
  for (const c of cats) { if (UNIVERSAL.has(c.slug)) continue; const s = await prisma.product.findMany({ where: { categoryId: c.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }, select: { id: true, sku: true, code: true, crossCode: true, title: true } }); if (s.length) stockByCat.set(c.id, s); }
  const testCats = cats.filter(c => stockByCat.has(c.id));
  const eng = new Map<number, string | undefined>(), lt = new Map<number, LinkageTargetType>();
  for (const kt of PANEL) { await throttle(); const d = await getVehicleDetails(kt).catch(() => null); eng.set(kt, d?.engineCode?.match(/\d{3}/)?.[0]); await throttle(); lt.set(kt, await inferLinkageTargetType(kt).catch(() => 'P' as LinkageTargetType)); }

  const hidden: Array<{ id: number; sku: string | null; title: string; slug: string; kt: number; textSame: boolean; genericTypical: boolean; descs: string[] }> = [];
  let done = 0;
  for (const cat of testCats) {
    const stock = stockByCat.get(cat.id)!;
    for (const kt of PANEL) {
      done++;
      const { nodeIds: frozen } = await resolveNodeIds(kt, cat.slug); let used = frozen;
      let arts = await fetchN(kt, frozen, undefined, 'oem');
      if (arts.length === 0 && stock.length) { const dyn = await resolveNodeIdsDynamic(kt, cat.slug, lt.get(kt)!).catch(() => null); if (dyn && dyn.nodeIds.length && JSON.stringify([...dyn.nodeIds].sort()) !== JSON.stringify([...used].sort())) { const re = await fetchN(kt, dyn.nodeIds, lt.get(kt)!, 'oem'); if (re.length) { arts = re; used = dyn.nodeIds; cacheSegmentNodeIds(kt, cat.slug, dyn.nodeIds); } } }
      if (!arts.length) continue;
      const oemSet = buildOemSet(arts); const artNum = new Set(arts.map(a => normalize(a.articleNumber)));
      const cands = stock.filter(p => { if (matchAndScoreOemSet(p, oemSet, eng.get(kt)) !== 1) return false; const m = [...new Set(getRefs(p).map(normalize).filter(n => oemSet.has(n)))]; return m.length > 0 && m.length <= 2 && !m.some(n => artNum.has(n)); });
      if (!cands.length) continue;
      const full = await fetchN(kt, used, undefined, 'full'); // pour descs + genericArticleId (classification)
      const expected = GEN[cat.slug] ?? [];
      for (const p of cands) {
        const art = p.sku ?? p.code ?? ''; const here = await linkage(art, kt); if (here !== 0) continue; const global = await linkage(art); if (global <= 0) continue; // pas masqué
        const refSet = new Set(getRefs(p).map(normalize).filter(n => oemSet.has(n)));
        const sources = full.filter(a => a.oemNumbers.some(o => refSet.has(normalize(o.articleNumber))));
        const descs = [...new Set(sources.map(a => a.genericArticleDescription).filter(Boolean))];
        const sgids = [...new Set(sources.map(a => a.genericArticleId).filter(Boolean))];
        const textSame = sharePartType(p.title, descs);
        const genericTypical = expected.length > 0 && sgids.some(g => expected.includes(g));
        hidden.push({ id: p.id, sku: p.sku, title: p.title, slug: cat.slug, kt, textSame, genericTypical, descs });
      }
      if (done % 100 === 0) process.stdout.write(`  …${done}/${testCats.length * PANEL.length} | masqués=${hidden.length}\n`);
    }
  }

  const distinct = new Map<number, typeof hidden[number] & { kts: number[] }>();
  for (const h of hidden) { const e = distinct.get(h.id) as any; if (e) e.kts.push(h.kt); else distinct.set(h.id, { ...h, kts: [h.kt] }); }
  const potentialFN = [...distinct.values()].filter(h => h.textSame || h.genericTypical);
  console.log(`\n── Produits masqués par le gate universel (panel) : ${distinct.size} distincts, ${hidden.length} occurrences ──`);
  for (const h of [...distinct.values()].sort((a, b) => b.kts.length - a.kts.length)) console.log(`  ${(h.textSame || h.genericTypical) ? '⚠FN?' : '✓FP '} #${h.id} ${h.sku} [${h.slug}] ×${h.kts.length} | texteMême=${h.textSame} genericTypique=${h.genericTypical} | "${h.title.slice(0, 34)}" src=[${h.descs.slice(0, 2).join('/')}]`);
  console.log(`\n→ Vrais FP (type différent, texte ET genericId) : ${distinct.size - potentialFN.length} | ⚠ FN POTENTIELS (type identique) : ${potentialFN.length}`);
  console.log(potentialFN.length === 0 ? '✓ AUCUN faux négatif : tous les produits masqués sont d\'un type ≠ catégorie (vrais FP).' : '⚠ Faux négatifs potentiels détectés → PARTIE 2 (sharePartType+genericId) doit être ajoutée au gate.');
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
