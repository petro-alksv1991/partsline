/**
 * Audit 5 — stock & visibilité (DB prod, lecture seule).
 *  A. Produits en stock sans catégorie OU dans une catégorie sans chemin visible.
 *  D. Catégories stock>0 réellement masquées (aucun ancêtre showOnHome=true).
 *  C. Échantillon 20 produits top-stock → trouvables dans TecDoc (searchArticlesByOem) ?
 * Usage: NODE_TLS_REJECT_UNAUTHORIZED=0 DATABASE_URL=<prod> npx tsx scripts/audit-stock-visibility.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { searchArticlesByOem } from '../lib/tecdoc';
import { getRefs, normalize } from '../lib/oem-match';

const url = process.env.DATABASE_URL ?? '';
const adapter = new PrismaPg({ connectionString: url, ...(url.includes('localhost') ? {} : { ssl: { rejectUnauthorized: false } }) });
const prisma = new PrismaClient({ adapter });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function main() {
  const cats = await prisma.category.findMany({ select: { id: true, slug: true, parentId: true, showOnHome: true } });
  const byId = new Map(cats.map(c => [c.id, c]));
  // Un chemin est "visible" si la catégorie ou un ancêtre a showOnHome=true.
  const visible = (id: number | null): boolean => {
    let cur = id != null ? byId.get(id) : undefined; let depth = 0;
    while (cur && depth++ < 10) { if (cur.showOnHome) return true; cur = cur.parentId != null ? byId.get(cur.parentId) : undefined; }
    return false;
  };

  const stock = await prisma.product.findMany({
    where: { isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
    select: { id: true, sku: true, code: true, crossCode: true, title: true, categoryId: true, quantityStock: true, quantityStore: true },
    orderBy: [{ quantityStock: 'desc' }],
  });
  console.log(`Produits actifs en stock : ${stock.length}`);

  // A — sans catégorie OU catégorie non visible
  const noCat = stock.filter(p => p.categoryId == null);
  const hiddenCat = stock.filter(p => p.categoryId != null && !visible(p.categoryId));
  console.log(`\n[A] Produits sans catégorie : ${noCat.length}`);
  for (const p of noCat.slice(0, 10)) console.log(`    ${p.sku ?? p.code}  ${p.title}  stock=${p.quantityStock}`);
  console.log(`[A] Produits dans catégorie SANS chemin visible (aucun ancêtre showOnHome) : ${hiddenCat.length}`);

  // D — catégories stock>0 réellement masquées
  const catStock = new Map<number, number>();
  for (const p of stock) if (p.categoryId != null) catStock.set(p.categoryId, (catStock.get(p.categoryId) ?? 0) + 1);
  const hiddenCats = [...catStock.entries()].filter(([id]) => !visible(id)).map(([id, n]) => ({ slug: byId.get(id)?.slug, n }));
  console.log(`\n[D] Catégories avec stock mais SANS chemin visible : ${hiddenCats.length}`);
  for (const c of hiddenCats.sort((a, b) => b.n - a.n)) console.log(`    ${c.slug}  (${c.n} produits)`);

  // C — 20 produits top-stock trouvables dans TecDoc ?
  console.log(`\n[C] Trouvabilité TecDoc — 20 produits top-stock (searchArticlesByOem, throttle 300ms) :`);
  const orphans: string[] = [];
  for (const p of stock.slice(0, 20)) {
    const refs = getRefs(p).map(normalize).filter(r => r.length >= 4);
    let found = false;
    for (const ref of refs.slice(0, 3)) {
      await sleep(300);
      const res = await searchArticlesByOem(ref, { perPage: 5 }).catch(() => []);
      if (res.length > 0) { found = true; break; }
    }
    if (!found) orphans.push(`${p.sku ?? p.code} (${p.title.slice(0, 40)})`);
    console.log(`    ${found ? '✓' : '✗ ORPHELIN'} ${p.sku ?? p.code}  stock=${p.quantityStock}`);
  }
  console.log(`\n[C] Orphelins TecDoc (jamais trouvés) : ${orphans.length}/20`);
  for (const o of orphans) console.log(`    ${o}`);

  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
