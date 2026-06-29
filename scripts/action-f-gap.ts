/**
 * ACTION F — Bug 1 « Kit vidange BVA » Sprinter 216 CDI (kType 32870) sur DB PROD.
 * Lecture seule. Détermine CAS A/B/C selon données prod réelles.
 *
 * Usage: DATABASE_URL=<prod> npx tsx scripts/action-f-gap.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getArticlesByVehicle, getVehicleDetails } from '../lib/tecdoc';
import { buildOemSet, matchAndScoreOemSet, getRefs, normalize } from '../lib/oem-match';

const SUB = 'kit-de-vidange-d-huile-pour-transmission-automatique';
const KT = 32870, NODES = [103475, 706914];

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const adapter = new PrismaPg({ connectionString: url, ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log(`DB = ${isLocal ? 'LOCALE' : 'PROD (' + url.split('@')[1]?.split('/')[0] + ')'}`);

  const cat = await prisma.category.findFirst({ where: { slug: SUB }, select: { id: true, name: true } });
  console.log(`\nCatégorie "${SUB}": ${cat ? `id=${cat.id} "${cat.name}"` : 'ABSENTE'}`);

  const inStock = cat ? await prisma.product.findMany({
    where: { AND: [{ category: { slug: SUB } }, { isActive: true }, { OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }] },
    select: { id: true, sku: true, code: true, crossCode: true, title: true, quantityStock: true, quantityStore: true },
  }) : [];
  console.log(`Produits en stock (isActive, stock>0) : ${inStock.length}`);

  const res = await getArticlesByVehicle({ kTypeNumber: KT, assemblyGroupNodeIds: NODES, linkageTargetType: 'L', fields: 'oem', perPage: 1000 });
  const oemSet = buildOemSet(res.articles);
  console.log(`TecDoc articles (nodeIds ${NODES.join(',')}, type 'L') : ${res.totalMatchingArticles} | oemSet=${oemSet.size}`);
  console.log('  refs principales TecDoc :');
  for (const a of res.articles.slice(0, 12)) console.log(`    ${a.mfrName} ${a.articleNumber}`);

  const matched = inStock.filter(p => matchAndScoreOemSet(p, oemSet) >= 0);
  console.log(`\nProduits DB dont refs ∈ oemSet : ${matched.length}`);
  for (const p of matched.slice(0, 15)) console.log(`  ✓ ${p.title} (refs: ${getRefs(p).slice(0, 4).map(normalize).join(', ')})`);

  console.log('\n── VERDICT ──');
  if (inStock.length === 0) {
    console.log('CAS B — 0 produit DB en stock dans cette catégorie → GAP CATALOGUE (créer docs/catalogue-gaps.md).');
  } else if (matched.length === 0) {
    console.log('CAS A — produits DB existent MAIS intersection=0 → bug normalisation OEM (corriger buildOemSet/normalize).');
    console.log('  Échantillon refs DB (normalisées) :');
    for (const p of inStock.slice(0, 10)) console.log(`    ${p.sku ?? p.code}: ${getRefs(p).slice(0, 5).map(normalize).join(', ')}`);
  } else {
    console.log('CAS C — produits DB ET intersection>0 → réplique EXACTE de la route pour voir ce qui s\'affiche :');
    // Réplique route.ts : scoring avec enginePrefix + ProductKtypeOverride.
    const vd = await getVehicleDetails(KT).catch(() => null);
    const enginePrefix = vd?.engineCode?.match(/\d{3}/)?.[0];
    console.log(`  engineCode=${vd?.engineCode ?? '?'} enginePrefix=${enginePrefix ?? 'none'} subType=${vd?.subLinkageTargetType}`);

    const scored = inStock.map(p => ({ p, score: matchAndScoreOemSet(p, oemSet, enginePrefix) })).filter(x => x.score >= 0);
    const overrides = await prisma.productKtypeOverride.findMany({ where: { kTypeNumber: KT, productId: { in: inStock.map(p => p.id) } }, select: { productId: true, status: true } });
    const ovMap = new Map(overrides.map(o => [o.productId, o.status]));
    const displayed = scored.filter(x => ovMap.get(x.p.id) !== 'incompatible');
    console.log(`  scored(score>=0)=${scored.length} | overrides=${overrides.length} | AFFICHÉS=${displayed.length}`);
    for (const x of displayed) console.log(`    [score=${x.score}] ${x.p.title}`);
    if (displayed.length > 0) {
      console.log('\n  → La route DEVRAIT afficher ces produits. "0 chez Andrij" = état antérieur (avant fix/réactivation) ou kType différent. PAS de bug code actuel.');
    } else {
      console.log('\n  → Tous masqués (override incompatible / engine family) → cause identifiée, à investiguer.');
    }
  }

  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
