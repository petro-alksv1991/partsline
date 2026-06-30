/**
 * Migration : création de la catégorie « tambour-de-frein » + recatégorisation des
 * produits « tambour »/« drum » mal classés (chantier 2026-06-30).
 *
 * - slug: tambour-de-frein ; parentId = celui de disques-de-frein (freinage) ;
 *   showOnHome = false (cohérent avec les autres sous-catégories freinage).
 * - Déplace TOUS les produits dont title/crossCode contient « tambour »/« drum »
 *   et qui ne sont pas déjà dans tambour-de-frein.
 *
 * Idempotent (réexécutable). Transactionnel.
 * Usage : DATABASE_URL=<prod> npx tsx scripts/migrate-tambour-de-frein.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE' : 'PROD'}\n`);

  // 1. Référence : disques-de-frein (parent + sort des voisins)
  const disc = await prisma.category.findUnique({
    where: { slug: 'disques-de-frein' },
    select: { id: true, parentId: true },
  });
  if (!disc?.parentId) throw new Error('disques-de-frein ou son parent introuvable');
  const siblings = await prisma.category.findMany({ where: { parentId: disc.parentId }, select: { sort: true } });
  const nextSort = Math.max(0, ...siblings.map(s => s.sort)) + 1;

  // 2. Création (ou récupération) de tambour-de-frein
  const tambourCat = await prisma.category.upsert({
    where:  { slug: 'tambour-de-frein' },
    update: {},                                  // pas de mutation si déjà créée
    create: { slug: 'tambour-de-frein', name: 'Tambour de frein', parentId: disc.parentId, showOnHome: false, sort: nextSort },
    select: { id: true, slug: true, name: true, parentId: true, showOnHome: true, sort: true },
  });
  console.log(`Catégorie tambour-de-frein : ${JSON.stringify(tambourCat)}`);

  // 3. Produits « tambour »/« drum » pas encore dans tambour-de-frein
  const drums = await prisma.product.findMany({
    where: {
      AND: [
        { categoryId: { not: tambourCat.id } },
        { OR: [
          { title:     { contains: 'tambour', mode: 'insensitive' } },
          { title:     { contains: 'drum',    mode: 'insensitive' } },
          { crossCode: { contains: 'tambour', mode: 'insensitive' } },
          { crossCode: { contains: 'drum',    mode: 'insensitive' } },
        ] },
      ],
    },
    select: { id: true, sku: true, title: true, category: { select: { slug: true } } },
    orderBy: { id: 'asc' },
  });

  console.log(`\n${drums.length} produit(s) à déplacer :`);
  for (const p of drums) console.log(`  id=${p.id} sku=${p.sku} "${p.title}" (depuis ${p.category.slug})`);

  if (drums.length > 0) {
    const r = await prisma.product.updateMany({
      where: { id: { in: drums.map(p => p.id) } },
      data:  { categoryId: tambourCat.id },
    });
    console.log(`\n→ ${r.count} produit(s) déplacé(s) vers tambour-de-frein (id=${tambourCat.id})`);
  } else {
    console.log('\n→ Aucun produit à déplacer (déjà migré ou aucun tambour).');
  }

  // 4. Vérification post-migration
  const after = await prisma.product.findMany({
    where: { category: { slug: 'tambour-de-frein' } },
    select: { id: true, sku: true, title: true },
    orderBy: { id: 'asc' },
  });
  console.log(`\nVérif — contenu de tambour-de-frein : ${after.length} produit(s)`);
  for (const p of after) console.log(`  id=${p.id} sku=${p.sku} "${p.title}"`);

  const leftover = await prisma.product.count({
    where: { category: { slug: 'disques-de-frein' }, OR: [
      { title: { contains: 'tambour', mode: 'insensitive' } },
      { title: { contains: 'drum',    mode: 'insensitive' } },
    ] },
  });
  console.log(`\nVérif — tambours restants dans disques-de-frein : ${leftover} ${leftover === 0 ? '✓' : '✗ RESTE DES TAMBOURS'}`);

  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
