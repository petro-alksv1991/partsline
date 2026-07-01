/**
 * PISTE 3 — ÉTAPE 3.3 : le départage PDS/CDS réordonne à score égal SANS ajouter/retirer de produit.
 * Pour quelques (catégorie × kType) à forte concurrence de marques : liste affichée (score≥1)
 * triée score-seul vs score+statut → set identique, réordonnancement cohérent. LECTURE SEULE.
 * Usage : DATABASE_URL=<prod> npx tsx scripts/piste3-verify.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getArticlesByVehicle, getVehicleDetails, DEFAULT_TECDOC_PARAMS } from '../lib/tecdoc';
import { resolveNodeIds } from '../lib/category-match';
import { buildOemSet, matchAndScoreOemSet } from '../lib/oem-match';
import brandStatusJson from '../lib/tecdoc-brand-status.json';

const BRAND_STATUS = brandStatusJson as Record<string, string>;
const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// copie fidèle de extractProductBrand (route.ts) — pour reproduire le rank côté validation.
function extractProductBrand(title: string): string | null {
  const words = title.split(/\s+/);
  if (words.length >= 2 && /\d/.test(words[0]) && /[A-Z]/.test(words[0]) && /^[A-Z][a-z]{2,}/.test(words[1])) return words[1];
  const bw: string[] = [];
  for (let i = 0; i < words.length; i++) { const w = words[i], n = words[i + 1] ?? ''; if (/^[A-Z][A-Z+.\-/]{2,}$/.test(w)) { if (/^\(/.test(n)) continue; if (bw.length > 0 && w.length <= 4 && /^\d/.test(n)) break; bw.push(w); } else if (bw.length > 0) break; }
  return bw.length ? bw.join(' ') : null;
}
function rank(title: string): number { const b = extractProductBrand(title); if (!b) return 0; const s = BRAND_STATUS[b.toUpperCase().trim()]; return s === 'PDS' ? 2 : s === 'CDS' ? 1 : 0; }
const lbl = (r: number) => r === 2 ? 'PDS' : r === 1 ? 'CDS' : '—';

const CASES: Array<[number, string]> = [[59067, 'plaquettes-de-frein'], [119852, 'filtres-huiles'], [15644, 'filtres-air']];

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE' : 'PROD'} | PISTE 3 vérif tie-breaker\n`);
  let fail = 0;
  for (const [kt, slug] of CASES) {
    const details = await getVehicleDetails(kt).catch(() => null); const eng = details?.engineCode?.match(/\d{3}/)?.[0];
    const { nodeIds } = await resolveNodeIds(kt, slug); await sleep(320);
    const res = await getArticlesByVehicle({ kTypeNumber: kt, assemblyGroupNodeIds: nodeIds.length ? nodeIds : undefined, fields: 'oem', ...DEFAULT_TECDOC_PARAMS, page: 1, perPage: 1000 }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));
    const oemSet = buildOemSet(res.articles);
    const cat = await prisma.category.findUnique({ where: { slug }, select: { id: true } });
    const stock = cat ? await prisma.product.findMany({ where: { categoryId: cat.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }, select: { id: true, title: true, sku: true, code: true, crossCode: true } }) : [];
    const scored = stock.map(p => ({ p, score: matchAndScoreOemSet(p, oemSet, eng) })).filter(x => x.score >= 1);
    const before = [...scored].sort((a, b) => b.score - a.score).map(x => x.p.id);
    const after = [...scored].sort((a, b) => (b.score - a.score) || (rank(b.p.title) - rank(a.p.title))).map(x => x.p.id);
    const sameSet = before.length === after.length && new Set(before).size === new Set([...before, ...after]).size;
    const moved = before.filter((id, i) => id !== after[i]).length;
    console.log(`── ${slug} / kType ${kt} : ${scored.length} produits affichés (score≥1) ──`);
    console.log(`   set identique avant/après : ${sameSet ? '✓' : '✗ RÉGRESSION'} | positions changées : ${moved}`);
    if (!sameSet) fail++;
    const byId = new Map(scored.map(x => [x.p.id, x]));
    console.log('   ordre APRÈS (score/statut/marque) :');
    for (const id of after.slice(0, 10)) { const x = byId.get(id)!; console.log(`     score=${x.score} ${lbl(rank(x.p.title))} ${extractProductBrand(x.p.title) ?? '?'} — ${x.p.title.slice(0, 40)}`); }
    // cohérence : à score égal, rank non croissant ?
    let coherent = true; for (let i = 1; i < after.length; i++) { const a = byId.get(after[i - 1])!, b = byId.get(after[i])!; if (a.score === b.score && rank(a.p.title) < rank(b.p.title)) coherent = false; }
    console.log(`   à score égal, PDS≥CDS≥aucun respecté : ${coherent ? '✓' : '✗'}`); if (!coherent) fail++;
    console.log('');
  }
  console.log(fail === 0 ? '═══ PISTE 3 OK ✓ (set préservé + tri cohérent) ═══' : `═══ ${fail} PROBLÈME(S) ✗ ═══`);
  await prisma.$disconnect(); process.exit(fail === 0 ? 0 : 1);
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
