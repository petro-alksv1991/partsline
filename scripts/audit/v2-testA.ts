/**
 * PHASE 4 — Test A sous MATCHING_V2 : les 42 FP prouvés sortent-ils du niveau « Compatible » ?
 * Critère d'acceptation : 42/42 FP retirés de LINKED (réapparaître en probable/incertaine est OK).
 * Reproduit l'identification FP du flux actuel (run.ts) puis applique decideProduct. LECTURE SEULE, DO.
 */
import * as dotenv from 'dotenv'; dotenv.config({ quiet: true });
import { PrismaPg } from '@prisma/adapter-pg'; import { PrismaClient } from '@prisma/client';
import * as fs from 'fs'; import * as path from 'path';
import { resolveNodeIds } from '../../lib/category-match';
import { buildOemSet, matchAndScoreOemSet, getRefs, normalize } from '../../lib/oem-match';
import { normalizeRef } from '../../lib/matching/normalizeRef';
import { getEngineIds, decideProduct, type LinkedArticleSet, type StockLike } from '../../lib/matching/engine';

const url = process.env.DATABASE_URL ?? ''; const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: strip(url), ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: false } }) });
const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const EP = '/services/TecdocToCatDLB.jsonEndpoint', KEY = process.env.TECDOC_API_KEY!, PROV = parseInt(process.env.TECDOC_PROVIDER_ID!, 10);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)); let last = 0;
async function post(b: any): Promise<any> { const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); try { const r = await fetch(`${BASE}${EP}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(b) }); return await r.json(); } catch { return null; } }
const bArt = (id: number, t: string, n: number[], perPage: number, page = 1) => ({ getArticles: { articleCountry: 'FR', provider: PROV, lang: 'fr', perPage, page, includeOEMNumbers: true, includeGenericArticles: true, linkageTargetId: id, linkageTargetType: t, ...(n.length ? { assemblyGroupNodeIds: n } : {}) } });
const bEx = (a: string, kt: number) => ({ getArticles: { articleCountry: 'FR', provider: PROV, lang: 'fr', perPage: 5, page: 1, searchQuery: a, searchType: 0, searchMatchType: 'exact', linkageTargetId: kt, linkageTargetType: 'P' } });
async function fetchAll(id: number, t: string, n: number[]) { const a: any[] = []; let pg = 1, mx = 1; do { const j = await post(bArt(id, t, n, 1000, pg)); a.push(...(j?.articles ?? [])); mx = j?.maxAllowedPage ?? 1; if (a.length >= 5000) break; pg++; } while (pg <= mx); return a; }

const FAMILIES: [string, string][] = [['filtration', 'filtres-air'], ['freinage', 'plaquettes-de-frein'], ['distribution', 'composants-et-courroie-accessoire'], ['amortisseurs', 'amortisseur']];
const TEST_A: [string, number][] = [['DR860EY', 108006], ['GZ029MP', 105905], ['AD591BQ', 26848], ['CQ012PC', 8684], ['GS627GS', 19977]];

async function main() {
  let fpTotal = 0, fpStillFirm = 0; const rows: any[] = []; const engCache = new Map<number, number[]>();
  for (const [plate, kType] of TEST_A) {
    if (!engCache.has(kType)) engCache.set(kType, await getEngineIds(kType, post));
    const engineIds = engCache.get(kType)!;
    for (const [fam, slug] of FAMILIES) {
      const cat = await prisma.category.findUnique({ where: { slug }, select: { id: true } }); if (!cat) continue;
      const { nodeIds } = await resolveNodeIds(kType, slug);
      const pArts = await fetchAll(kType, 'P', nodeIds);
      const mArts: any[] = []; for (const e of engineIds) mArts.push(...await fetchAll(e, 'M', nodeIds));
      const artNoIndex = new Map<string, Set<string>>(); const oeIndex = new Map<string, number>(); const linkedRefs = new Set<string>(); const genArtIds = new Set<number>();
      for (const a of [...pArts, ...mArts]) { const an = normalizeRef(a.articleNumber); if (an) { const s = artNoIndex.get(an) ?? new Set<string>(); if (a.mfrName) s.add(String(a.mfrName).toUpperCase()); artNoIndex.set(an, s); if (a.mfrId != null) linkedRefs.add(`${a.mfrId}|${an}`); } for (const o of a.oemNumbers ?? []) { const on = normalizeRef(o.articleNumber); if (on) oeIndex.set(on, (oeIndex.get(on) ?? 0) + 1); } }
      const set: LinkedArticleSet = { linkedRefs, artNoIndex, oeIndex, oeToConstructors: new Map(), genArtIds, meta: { kType, nodeIds, engineIds, pArticles: pArts.length, mArticles: mArts.length, mExtra: 0, pages: 0, truncatedHard: false } };
      const artNumSet = new Set(pArts.map(a => normalize(a.articleNumber)));
      // Baseline audit = oemSet complet (perPage=1000, comme run.ts / route catégorie) → les 42 FP.
      const oem50 = buildOemSet(pArts.map((a: any) => ({ articleNumber: a.articleNumber, oemNumbers: (a.oemNumbers ?? []).map((o: any) => ({ articleNumber: o.articleNumber })), genericArticleDescription: null })));

      const stock = await prisma.product.findMany({ where: { categoryId: cat.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
      let fp = 0, firm = 0; const stillFirmEx: any[] = [];
      for (const p of stock) {
        // identification FP « flux actuel » : affiché sans-gate, PAS via son n° d'article, linkage=0
        const shown = matchAndScoreOemSet(p, oem50, undefined) >= 1;
        if (!shown) continue;
        const matched = [...new Set(getRefs(p).map(normalize).filter(n => oem50.has(n)))];
        if (matched.some(n => artNumSet.has(n))) continue; // via n° d'article → pas FP
        const lk = await post(bEx(p.sku ?? p.code ?? '', kType)); if ((lk?.totalMatchingArticles ?? 0) !== 0) continue; // lié → pas FP
        fp++;
        const d = decideProduct(p as StockLike, set);
        if (d.tier === 'LINKED') { firm++; stillFirmEx.push({ id: p.id, sku: p.sku }); }
      }
      fpTotal += fp; fpStillFirm += firm;
      rows.push({ plate, kType, fam, slug, fpBefore: fp, fpStillFirmAfter: firm, stillFirmEx });
      console.log(`${plate}/kt${kType} [${fam}] FP(flux actuel)=${fp} → encore « Compatible » en V2 = ${firm}`);
    }
  }
  fs.writeFileSync(path.join(__dirname, 'v2-testA-results.json'), JSON.stringify(rows, null, 2));
  console.log(`\n═══ TEST A / V2 ═══`);
  console.log(`FP prouvés (flux actuel) : ${fpTotal}`);
  console.log(`FP encore au niveau « Compatible » sous V2 : ${fpStillFirm}`);
  console.log(`Critère 42/42 : ${fpTotal - fpStillFirm}/${fpTotal} FP retirés de « Compatible » → ${fpStillFirm === 0 ? '✅ OK' : '🔴 ÉCHEC'}`);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
