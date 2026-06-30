/**
 * Audit catalogue final — AXE 2 (couverture nodeId), partie statique (DB only).
 * Classe chaque catégorie en stock : override figé non vide / troncature [] / sans override (fallback).
 * Usage : DATABASE_URL=<prod> npx tsx scripts/audit-catalogue-axe2.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { SLUG_NODEID_OVERRIDE } from '../lib/category-match';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const UNIVERSAL = new Set(['lubrifiants', 'nettoyant-et-absorbant', 'pneus-jantes-et-accessoires']);

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE ⚠' : 'PROD'} | AXE 2 (statique)\n`);
  const cats = await prisma.category.findMany({ select: { id: true, slug: true } });
  const stock = await prisma.product.groupBy({ by: ['categoryId'], _count: { _all: true }, where: { isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] } });
  const cntByCat = new Map(stock.map(s => [s.categoryId, s._count._all]));
  const inStock = cats.filter(c => (cntByCat.get(c.id) ?? 0) > 0).map(c => ({ slug: c.slug, n: cntByCat.get(c.id)! })).sort((a, b) => b.n - a.n);

  const withOverride: typeof inStock = [], truncated: typeof inStock = [], universal: typeof inStock = [], fallback: typeof inStock = [];
  for (const c of inStock) {
    if (UNIVERSAL.has(c.slug)) { universal.push(c); continue; }
    const ov = SLUG_NODEID_OVERRIDE[c.slug];
    if (ov === undefined) fallback.push(c);
    else if (ov.length === 0) truncated.push(c);
    else withOverride.push(c);
  }
  console.log(`Catégories en stock>0 : ${inStock.length}`);
  console.log(`  override figé non vide : ${withOverride.length}`);
  console.log(`  troncature [] (gap TecDoc connu) : ${truncated.length} → ${truncated.map(c => `${c.slug}(${c.n})`).join(', ')}`);
  console.log(`  universelles (hors OEM-filter) : ${universal.length} → ${universal.map(c => `${c.slug}(${c.n})`).join(', ')}`);
  console.log(`  SANS override → fallback dynamique : ${fallback.length}`);
  for (const c of fallback) console.log(`     ⚠ ${c.slug} (stock=${c.n})`);
  console.log('\n--- catégories à override figé (récap) ---');
  for (const c of withOverride) console.log(`  ${String(c.n).padStart(4)}  ${c.slug} → [${SLUG_NODEID_OVERRIDE[c.slug].join(',')}]`);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
