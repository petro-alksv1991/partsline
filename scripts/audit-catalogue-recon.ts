/**
 * Audit catalogue final — RECON (DB only, aucun appel TecDoc). Dimensionne les axes 1/4.
 * Usage : DATABASE_URL=<prod> npx tsx scripts/audit-catalogue-recon.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });

const UNIVERSAL = new Set(['lubrifiants', 'nettoyant-et-absorbant', 'pneus-jantes-et-accessoires']);
// SKU interne pur (pas de réf OE/aftermarket) — ne sera jamais trouvé dans TecDoc.
const INTERNAL_SKU = /^SKU-\d/i;

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE ⚠' : 'PROD'}\n`);

  const cats = await prisma.category.findMany({ select: { id: true, slug: true, name: true, parentId: true } });
  const catById = new Map(cats.map(c => [c.id, c]));

  const stock = await prisma.product.findMany({
    where: { isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
    select: { id: true, sku: true, code: true, crossCode: true, categoryId: true },
  });
  console.log(`Produits actifs en stock>0 : ${stock.length}`);

  // SKU interne vs réf exploitable
  const internal = stock.filter(p => {
    const ref = p.sku ?? p.code ?? '';
    return INTERNAL_SKU.test(ref);
  });
  const noRef = stock.filter(p => !(p.sku || p.code));
  console.log(`  dont SKU interne (SKU-…) : ${internal.length} | sans sku NI code : ${noRef.length}`);
  console.log(`  → produits avec réf exploitable (candidats searchType=0) : ${stock.length - internal.length}`);

  // Distribution par catégorie (non universelles), tri desc
  const byCat = new Map<number, number>();
  for (const p of stock) byCat.set(p.categoryId, (byCat.get(p.categoryId) ?? 0) + 1);
  const dist = [...byCat.entries()]
    .map(([id, n]) => ({ slug: catById.get(id)?.slug ?? `#${id}`, n, universal: UNIVERSAL.has(catById.get(id)?.slug ?? '') }))
    .sort((a, b) => b.n - a.n);
  console.log(`\nCatégories avec stock>0 : ${dist.length}`);
  console.log('Top 20 par volume :');
  for (const d of dist.slice(0, 20)) console.log(`  ${String(d.n).padStart(4)}  ${d.slug}${d.universal ? ' (universelle)' : ''}`);
  console.log(`Catégories >30 produits : ${dist.filter(d => d.n > 30).map(d => `${d.slug}(${d.n})`).join(', ')}`);

  // 3 catégories stock=0 documentées (audit-multisegment) — toujours 0 ?
  const watch = ['ressort-lames-arrire', 'lectrovanne-de-turbo', 'capteur-de-pression-de-suralimentation'];
  console.log('\nCatégories stock=0 documentées (re-check) :');
  for (const slug of watch) {
    const c = cats.find(x => x.slug === slug);
    if (!c) { console.log(`  ${slug} : ABSENTE de la DB`); continue; }
    const n = await prisma.product.count({ where: { categoryId: c.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] } });
    console.log(`  ${slug} (id=${c.id}) : stock actif=${n} ${n === 0 ? '(toujours 0 ✓)' : '⚠ STOCK AJOUTÉ → investiguer'}`);
  }

  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
