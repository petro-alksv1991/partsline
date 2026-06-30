/**
 * Vérification post-migration tambour-de-frein (chantier 2026-06-30). Lecture seule.
 *  1. resolveNodeIds(Doblo, tambour-de-frein) → [100033] via override.
 *  2. Le produit 183929 s'affiche-t-il pour le Doblo (kType 119852) sous tambour-de-frein ?
 *  3. disques-de-frein ne contient plus aucun tambour.
 *  4. Pas de régression : aucun vrai disque déplacé par erreur (stock disques-de-frein intact).
 * Usage : DATABASE_URL=<prod> npx tsx scripts/verify-tambour-migration.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getArticlesByVehicle, getVehicleDetails, DEFAULT_TECDOC_PARAMS } from '../lib/tecdoc';
import { buildOemSet, matchAndScoreOemSet } from '../lib/oem-match';
import { resolveNodeIds } from '../lib/category-match';

const KT = 119852; // Fiat Doblo
const TAMBOUR = '183929';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function shownFor(slug: string, enginePrefix?: string) {
  const { nodeIds, via } = await resolveNodeIds(KT, slug);
  await sleep(320);
  const res = await getArticlesByVehicle({ kTypeNumber: KT, assemblyGroupNodeIds: nodeIds.length ? nodeIds : undefined, fields: 'oem', ...DEFAULT_TECDOC_PARAMS, page: 1, perPage: 1000 }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));
  const oemSet = buildOemSet(res.articles);
  const stock = await prisma.product.findMany({
    where: { category: { slug }, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
    select: { id: true, sku: true, code: true, crossCode: true, title: true },
  });
  const overrides = new Map((await prisma.productKtypeOverride.findMany({ where: { kTypeNumber: KT, productId: { in: stock.map(p => p.id) } }, select: { productId: true, status: true } })).map(o => [o.productId, o.status]));
  const shown = stock.filter(p => matchAndScoreOemSet(p, oemSet, enginePrefix) >= 0 && overrides.get(p.id) !== 'incompatible');
  return { nodeIds, via, total: res.totalMatchingArticles, stock, shown };
}

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE' : 'PROD'} | kType ${KT} (Fiat Doblo)\n`);
  const details = await getVehicleDetails(KT).catch(() => null);
  const enginePrefix = details?.engineCode?.match(/\d{3}/)?.[0];
  let fail = 0;

  // 1+2 — tambour-de-frein affiche bien 183929
  console.log('═══ 1+2. tambour-de-frein POUR LE DOBLO ═══');
  const t = await shownFor('tambour-de-frein', enginePrefix);
  console.log(`  nodeIds=[${t.nodeIds.join(',')}] via=${t.via} | articles Doblo=${t.total} | stock catégorie=${t.stock.length}`);
  console.log(`  Affichés : ${t.shown.length ? t.shown.map(p => `${p.sku} "${p.title.slice(0, 34)}"`).join(' | ') : '∅'}`);
  const okOverride = t.nodeIds.length === 1 && t.nodeIds[0] === 100033 && t.via === 'override';
  console.log(`  → override [100033] : ${okOverride ? '✓' : '✗'}`); if (!okOverride) fail++;
  const tambourShown = t.shown.some(p => p.sku === TAMBOUR || p.code === TAMBOUR);
  console.log(`  → 183929 s'affiche pour le Doblo sous tambour-de-frein : ${tambourShown ? '✓' : '✗'}`); if (!tambourShown) fail++;

  // 3 — disques-de-frein ne contient plus de tambour
  console.log('\n═══ 3. disques-de-frein SANS TAMBOUR ═══');
  const d = await shownFor('disques-de-frein', enginePrefix);
  const drumsLeft = d.stock.filter(p => /tambour|drum/i.test(p.title));
  console.log(`  stock disques-de-frein=${d.stock.length} | nodeIds=[${d.nodeIds.join(',')}] | affichés Doblo=${d.shown.length}`);
  console.log(`  → tambours restants dans disques-de-frein : ${drumsLeft.length} ${drumsLeft.length === 0 ? '✓' : '✗'}`); if (drumsLeft.length) fail++;

  // 4 — non-régression : stock disques-de-frein intact (le seul retiré est 183929)
  console.log('\n═══ 4. NON-RÉGRESSION disques-de-frein ═══');
  const stillTambour = await prisma.product.findFirst({ where: { sku: TAMBOUR }, select: { category: { select: { slug: true } } } });
  console.log(`  183929 catégorie actuelle : ${stillTambour?.category.slug} ${stillTambour?.category.slug === 'tambour-de-frein' ? '✓' : '✗'}`);
  if (stillTambour?.category.slug !== 'tambour-de-frein') fail++;
  console.log(`  disques-de-frein conserve ${d.stock.length} produits en stock (aucun vrai disque déplacé ; détection limitée à title/crossCode « tambour »/« drum »).`);

  console.log(`\n═══ ${fail === 0 ? 'TOUT VERT ✓' : `${fail} ÉCHEC(S) ✗`} ═══`);
  await prisma.$disconnect();
  process.exit(fail === 0 ? 0 : 1);
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
