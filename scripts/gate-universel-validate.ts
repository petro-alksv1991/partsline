/**
 * VALIDATION gate universel (sans dépendance ProductRiskFlag). Reproduit fidèlement la décision
 * du gate route.ts : candidat (score=1, ≤2 réfs OE, via oemNumber SEUL) → here=linkage(kType) ;
 * here>0 show ; here=0 & global>0 hide ; here=0 & global=0 show (SKU interne, sûreté FN) ; -1 show.
 *
 * A) 47 occurrences avérées → toutes MASQUÉES sans jamais consulter ProductRiskFlag.
 * B) 0 faux négatif : les produits masqués ont tous global>0 ; un témoin OE-only à SKU interne
 *    (global=0) reste affiché.
 * C) Produit FICTIF jamais flaggé (id 999999, réfs d'un polluant réel) → MASQUÉ par le pattern seul.
 * LECTURE SEULE. Usage : DATABASE_URL=<prod> npx tsx scripts/gate-universel-validate.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getArticlesByVehicle, getVehicleDetails, inferLinkageTargetType, countArticleVehicleLinkage, DEFAULT_TECDOC_PARAMS, type LinkageTargetType, type TecDocArticle } from '../lib/tecdoc';
import { resolveNodeIds, sharePartType } from '../lib/category-match';
import { buildOemSet, matchAndScoreOemSet, getRefs, normalize } from '../lib/oem-match';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let last = 0; async function throttle() { const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); }
type P = { id: number; sku: string | null; code: string | null; crossCode: string | null; title?: string };
async function linkage(art: string, kt?: number): Promise<number> { for (let i = 0; i < 3; i++) { await throttle(); const c = await countArticleVehicleLinkage(art, kt, 'P'); if (c >= 0) return c; await sleep(500 * (i + 1)); } return -1; }

const NODES: Record<string, number[]> = { bras: [100208], direction: [100199, 100012, 100594, 100591], barre: [100573, 100210], rotule: [100581], cardan: [100062, 100805, 100703], culbuteur: [100424], kitprot: [100371] };
const OCC: Array<[number, number, keyof typeof NODES]> = [
  [42, 59067, 'bras'], [73, 59067, 'bras'], [76, 59067, 'bras'], [73, 106635, 'bras'], [76, 106635, 'bras'], [73, 128181, 'bras'], [76, 128181, 'bras'], [278, 132326, 'bras'],
  [45, 32870, 'direction'], [45, 15965, 'direction'], [45, 59067, 'direction'], [45, 106635, 'direction'], [45, 128181, 'direction'], [82, 23383, 'direction'], [45, 31537, 'direction'],
  [4913, 32870, 'barre'], [4913, 119579, 'barre'], [4913, 15965, 'barre'], [4717, 117840, 'barre'], [4717, 31537, 'barre'], [4911, 7069, 'barre'], [4717, 132326, 'barre'], [4827, 3741, 'barre'], [4845, 3741, 'barre'], [5025, 733, 'barre'],
  [60, 23383, 'rotule'], [425, 59067, 'cardan'], [5017, 32870, 'culbuteur'], [5017, 119579, 'culbuteur'],
  [42, 138701, 'bras'], [73, 138701, 'bras'], [76, 138701, 'bras'], [75, 108851, 'bras'], [45, 19977, 'direction'], [45, 55337, 'direction'], [45, 138701, 'direction'],
  [4827, 119852, 'barre'], [4845, 119852, 'barre'], [4717, 19050, 'barre'], [4827, 19050, 'barre'], [4845, 19050, 'barre'], [4942, 11130, 'barre'], [4846, 11130, 'barre'], [60, 119852, 'rotule'], [5017, 108006, 'culbuteur'], [5017, 55337, 'culbuteur'], [4957, 113674, 'kitprot'],
];

const nodeCache = new Map<string, { oemSet: Set<string>; artNum: Set<string>; refToDescs: Map<string, Set<string>> }>();
async function nodeSets(kt: number, nodes: number[]) {
  const k = `${kt}:${nodes.join(',')}`; if (nodeCache.has(k)) return nodeCache.get(k)!;
  await throttle();
  const r = await getArticlesByVehicle({ kTypeNumber: kt, assemblyGroupNodeIds: nodes, fields: 'generic', ...DEFAULT_TECDOC_PARAMS, page: 1, perPage: 1000 }).catch(() => ({ articles: [] as TecDocArticle[], totalMatchingArticles: 0 }));
  const refToDescs = new Map<string, Set<string>>();
  for (const a of r.articles) { if (!a.genericArticleDescription) continue; for (const o of a.oemNumbers) { const n = normalize(o.articleNumber); const s = refToDescs.get(n) ?? new Set<string>(); s.add(a.genericArticleDescription); refToDescs.set(n, s); } }
  const out = { oemSet: buildOemSet(r.articles), artNum: new Set(r.articles.map(a => normalize(a.articleNumber))), refToDescs };
  nodeCache.set(k, out); return out;
}

// Décision du gate universel + garde sharePartType (réplique route.ts).
async function gate(p: P, kt: number, nodes: number[], eng?: string): Promise<{ decision: string; here?: number; global?: number }> {
  const { oemSet, artNum, refToDescs } = await nodeSets(kt, nodes);
  if (matchAndScoreOemSet(p as any, oemSet, eng) !== 1) return { decision: 'not-candidate(score≠1)' };
  const m = [...new Set(getRefs(p as any).map(normalize).filter(n => oemSet.has(n)))];
  if (m.length === 0 || m.length > 2 || m.some(n => artNum.has(n))) return { decision: 'not-candidate(pattern)' };
  const descs = [...new Set(m.flatMap(r => [...(refToDescs.get(r) ?? [])]))];
  if (sharePartType(p.title ?? '', descs)) return { decision: 'show(type identique)' }; // garde faux négatif
  const art = p.sku ?? p.code ?? '';
  const here = await linkage(art, kt);
  if (here !== 0) return { decision: 'show', here };
  const global = await linkage(art);
  return { decision: global > 0 ? 'hide' : 'show', here, global };
}

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE' : 'PROD'} | VALIDATION gate universel\n`);
  let fail = 0;
  const ids = [...new Set(OCC.map(o => o[0]))];
  const prods = new Map((await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, sku: true, code: true, crossCode: true, title: true } })).map(p => [p.id, p]));
  const eng = new Map<number, string | undefined>();
  for (const kt of [...new Set(OCC.map(o => o[1]))]) { await throttle(); const d = await getVehicleDetails(kt).catch(() => null); eng.set(kt, d?.engineCode?.match(/\d{3}/)?.[0]); }

  console.log('── A) 47 occurrences → masquées SANS flag ──');
  let aOk = 0;
  for (const [pid, kt, sk] of OCC) {
    const p = prods.get(pid); if (!p) { console.log(`  ✗ #${pid} absent DB`); fail++; continue; }
    const r = await gate(p, kt, NODES[sk], eng.get(kt));
    if (r.decision === 'hide') aOk++; else { fail++; console.log(`  ✗ #${pid}×${kt} ${sk} → ${r.decision} (here=${r.here} global=${r.global})`); }
  }
  console.log(`  → ${aOk}/${OCC.length} masquées ${aOk === OCC.length ? '✓' : '✗'}\n`);

  console.log('── B) Absence de faux négatif ──');
  // B1) témoin OE-only à SKU interne (global=0) → doit rester AFFICHÉ.
  const witnesses = await prisma.product.findMany({ where: { sku: { in: ['SKU-1781035188908-783', 'SKU-1778850987979'] } }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
  for (const w of witnesses) {
    const r = await gate(w, 59067, [100260], undefined); // filtres-air node 100260
    const ok = r.decision !== 'hide';
    console.log(`  B1 SKU interne ${w.sku} (#${w.id}) → ${r.decision} ${ok ? '✓ non masqué' : '✗ FAUX NÉGATIF'}`);
    if (!ok) fail++;
  }
  // B2) témoins LÉGITIMES de MÊME TYPE (marques certifiées matchées par OE partagé) → jamais masqués
  //     par la garde sharePartType, même si non liés au véhicule. C'est LA protection anti-faux-négatif.
  const legitPads = await prisma.product.findMany({ where: { id: { in: [4694, 4620, 743, 4710, 439] } }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
  const nodeOf: Record<number, [number, number[]]> = { 4694: [59067, [100030]], 4620: [59067, [100030]], 743: [59067, [100030]], 4710: [59067, [100581]], 439: [59067, [100354, 100391]] };
  for (const w of legitPads) {
    const [kt, nodes] = nodeOf[w.id]; const r = await gate(w, kt, nodes, undefined);
    const ok = r.decision !== 'hide';
    console.log(`  B2 légitime même-type #${w.id} ${w.sku} "${(w.title ?? '').slice(0, 32)}" @${kt} → ${r.decision} ${ok ? '✓ non masqué' : '✗ FAUX NÉGATIF'}`);
    if (!ok) fail++;
  }

  console.log('\n── C) Produit FICTIF jamais flaggé → masqué par le pattern seul ──');
  const real = prods.get(45)!; // STELLOX 1417203SX, crossCode contient 4F0422831 (global>0, non lié 55337)
  const fake: P = { id: 999999, sku: real.sku, code: real.code, crossCode: real.crossCode, title: 'FICTIF ' + real.title };
  const rc = await gate(fake, 55337, NODES.direction, eng.get(55337));
  console.log(`  fictif #999999 (réfs STELLOX) / kType 55337 direction → ${rc.decision} (here=${rc.here} global=${rc.global}) ${rc.decision === 'hide' ? '✓ BLOQUÉ sans flag' : '✗'}`);
  if (rc.decision !== 'hide') fail++;
  // fictif à SKU inconnu de TecDoc → doit rester affiché (sûreté FN)
  const fake2: P = { id: 999998, sku: 'FAKE-INTERNAL-999998', code: null, crossCode: real.crossCode };
  const rc2 = await gate(fake2, 55337, NODES.direction, eng.get(55337));
  console.log(`  fictif #999998 (SKU inconnu TecDoc) / 55337 → ${rc2.decision} (global=${rc2.global}) ${rc2.decision !== 'hide' ? '✓ non masqué (sûreté FN)' : '✗ masqué à tort'}`);
  if (rc2.decision === 'hide') fail++;

  console.log(`\n═══ ${fail === 0 ? 'GATE UNIVERSEL VALIDÉ ✓' : `${fail} ÉCHEC(S) ✗`} ═══`);
  await prisma.$disconnect(); process.exit(fail === 0 ? 0 : 1);
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
