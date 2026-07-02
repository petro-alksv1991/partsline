/**
 * ÉTAПА 4 (перевірка ПРОД) — для кожного сирого FP, знайденого full-qa-validation (яка НЕ
 * застосовує blocklist), відтворюємо ТОЧНО пайплайн route.ts З УСІМА фіксами:
 *   1. buildOemSet({ excludeSubcomponentOems: true })  — blocklist під-компонентів
 *   2. matchAndScoreOemSet на ВІДФІЛЬТРОВАНОМУ set
 *   3. gate «preuve de linkage»: score=1, ≤2 réfs, не через n° d'article, тип≠категорія + linkage=0 → сховати
 *      (запобіжник sharePartType: той самий тип → НЕ ховаємо; linkage global=0 → НЕ ховаємо)
 *   4. існуючий ProductKtypeOverride
 * Вердикт: SHOWN у проді (реальний FP → потрібен override) чи HIDDEN (вже покрито blocklist/gate/override).
 * LECTURE SEULE. Réponses brutes conservées.
 */
import { prisma, tecdocRaw, bodyArticlesByVehicle, bodyArticleExact, flushCaptures, norm } from './_audit-lib';
import { resolveNodeIds, sharePartType } from '../lib/category-match';
import { getRefs, buildOemSet, matchAndScoreOemSet, isSubcomponentDescription } from '../lib/oem-match';
import { getVehicleDetails, inferLinkageTargetType, type LinkageTargetType } from '../lib/tecdoc';
import * as fs from 'fs';

// 50 сирих FP-пар (kType, productId) з /tmp/qa-batch3.log.
const PAIRS: Array<[number, number]> = [
  [106266,45],[106266,4717],[106266,4827],[106266,4845],[106279,45],[106279,4827],[106279,4845],[106279,4877],
  [10878,45],[10878,4957],[10878,5025],[10878,78],[10929,45],[129833,185],[129833,186],[131250,4708],[131250,5017],
  [133255,65],[133255,66],[133255,75],[145525,4717],[145525,4827],[145525,4845],[14983,140],[14983,42],[14983,4815],
  [14983,4977],[16658,45],[16658,4717],[16658,4827],[16658,4845],[18691,60],[19053,4717],[19053,4827],[19053,4845],
  [19634,45],[19634,73],[19634,76],[31011,45],[31011,4827],[31011,4845],[31011,4903],[31011,727],[45231,185],[45231,186],
  [57393,45],[57393,4717],[5853,45],[5853,4717],[5853,58],
];

type RawArticle = { articleNumber: string; oemNumbers?: { articleNumber: string }[]; genericArticles?: { genericArticleDescription?: string }[] };
const toLib = (raw: RawArticle[]) => raw.map(a => ({ articleNumber: a.articleNumber, oemNumbers: (a.oemNumbers ?? []).map(o => ({ articleNumber: o.articleNumber })), genericArticleDescription: a.genericArticles?.[0]?.genericArticleDescription ?? null }));

const nodeCache = new Map<string, { filtered: Set<string>; artNumSet: Set<string>; refToDescs: Map<string, Set<string>>; enginePrefix?: string; lt: LinkageTargetType }>();
async function ctxFor(kType: number, slug: string) {
  const key = `${kType}|${slug}`;
  if (nodeCache.has(key)) return nodeCache.get(key)!;
  const lt = (await inferLinkageTargetType(kType).catch(() => 'P')) as LinkageTargetType;
  const details = await getVehicleDetails(kType).catch(() => null);
  const enginePrefix = details?.engineCode?.match(/\d{3}/)?.[0];
  const { nodeIds } = await resolveNodeIds(kType, slug);
  const raw = await tecdocRaw(`e4pv:getArticles:kt${kType}:${slug}`, bodyArticlesByVehicle(kType, nodeIds, lt));
  const libArts = toLib(raw?.articles ?? []);
  const filtered = buildOemSet(libArts, { excludeSubcomponentOems: true });
  const artNumSet = new Set(libArts.map(a => norm(a.articleNumber)));
  const refToDescs = new Map<string, Set<string>>();
  for (const a of libArts) { if (!a.genericArticleDescription) continue; for (const o of a.oemNumbers) { const n = norm(o.articleNumber); const s = refToDescs.get(n) ?? new Set<string>(); s.add(a.genericArticleDescription); refToDescs.set(n, s); } }
  const ctx = { filtered, artNumSet, refToDescs, enginePrefix, lt };
  nodeCache.set(key, ctx);
  return ctx;
}

async function linkage(ref: string, kType: number | undefined, lt: LinkageTargetType, label: string): Promise<number> {
  if (!ref) return -1;
  const r = await tecdocRaw(label, bodyArticleExact(ref, kType, lt));
  return r ? (r.totalMatchingArticles ?? r.articles?.length ?? 0) : -1;
}

async function main() {
  const ids = [...new Set(PAIRS.map(p => p[1]))];
  const prods = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, sku: true, code: true, crossCode: true, title: true, category: { select: { slug: true } } } });
  const pById = new Map(prods.map(p => [p.id, p]));
  const overrides = await prisma.productKtypeOverride.findMany({ where: { OR: PAIRS.map(([kt, pid]) => ({ kTypeNumber: kt, productId: pid })) }, select: { productId: true, kTypeNumber: true, status: true } });
  const hasOverride = (kt: number, pid: number) => overrides.find(o => o.kTypeNumber === kt && o.productId === pid)?.status;

  const shown: any[] = [], handled: any[] = [];
  for (const [kt, pid] of PAIRS) {
    const p = pById.get(pid); if (!p) continue;
    const slug = p.category!.slug;
    const ov = hasOverride(kt, pid);
    if (ov === 'incompatible') { handled.push({ kt, pid, sku: p.sku, slug, why: 'override incompatible existant' }); continue; }
    const ctx = await ctxFor(kt, slug);
    const score = matchAndScoreOemSet(p, ctx.filtered, ctx.enginePrefix);
    if (score < 1) { handled.push({ kt, pid, sku: p.sku, slug, why: `blocklist: score=${score} sur oemSet filtré (réf sous-composant exclue)` }); continue; }
    // score>=1 sur set filtré → candidat au gate
    const matched = [...new Set(getRefs(p).map(norm).filter(n => ctx.filtered.has(n)))];
    const viaArticle = matched.some(n => ctx.artNumSet.has(n));
    if (viaArticle || score === 2) { shown.push({ kt, pid, sku: p.sku, slug, why: `SHOWN — via n° article/score2 (légitime, non-FP)`, matched }); continue; }
    if (matched.length === 0 || matched.length > 2) { shown.push({ kt, pid, sku: p.sku, slug, why: `SHOWN — ${matched.length} réfs (hors périmètre gate ≤2)`, matched }); continue; }
    const descs = [...new Set(matched.flatMap(r => [...(ctx.refToDescs.get(r) ?? [])]))];
    if (sharePartType(p.title, descs)) { shown.push({ kt, pid, sku: p.sku, slug, why: `SHOWN — sharePartType (même type: ${descs.join('/')}) → gate ne masque pas`, matched, descs }); continue; }
    // тип≠категорія → перевіряємо linkage
    const art = p.sku ?? p.code ?? '';
    const here = await linkage(art, kt, ctx.lt, `e4pv:lk:${pid}:kt${kt}`);
    if (here !== 0) { shown.push({ kt, pid, sku: p.sku, slug, why: `SHOWN — linkage here=${here} (>0 compatible / -1 erreur)`, matched }); continue; }
    const global = await linkage(art, undefined, ctx.lt, `e4pv:lkG:${pid}`);
    if (global > 0) handled.push({ kt, pid, sku: p.sku, slug, why: `gate LINKAGE_PROOF: type≠cat + here=0 + global=${global} → MASQUÉ`, matched, descs });
    else shown.push({ kt, pid, sku: p.sku, slug, why: `SHOWN — global=0 (SKU inconnu TecDoc → sécurité FN)`, matched });
  }

  console.log(`\n═══ VÉRIFICATION PROD (${PAIRS.length} FP bruts) ═══`);
  console.log(`HANDLED (non montré en prod) : ${handled.length}`);
  for (const h of handled) console.log(`  ✓ kt${h.kt} #${h.pid} ${h.sku} [${h.slug.slice(0,22)}] — ${h.why}`);
  console.log(`\n🔴 SHOWN en prod (vrais FP à corriger) : ${shown.length}`);
  for (const s of shown) console.log(`  🔴 kt${s.kt} #${s.pid} ${s.sku} [${s.slug.slice(0,22)}] — ${s.why}`);

  // Групуємо HANDLED за причиною
  const byWhy: Record<string, number> = {};
  for (const h of handled) { const k = h.why.startsWith('blocklist') ? 'blocklist' : h.why.startsWith('gate') ? 'gate linkage' : h.why.startsWith('override') ? 'override existant' : 'autre'; byWhy[k] = (byWhy[k] ?? 0) + 1; }
  console.log('\nHANDLED par mécanisme :', JSON.stringify(byWhy));

  fs.writeFileSync('docs/.e4-prodverify.json', JSON.stringify({ shown, handled }, null, 2));
  flushCaptures('etape4_prodverify');
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
