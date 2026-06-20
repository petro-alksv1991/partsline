/**
 * Insère les overrides manuels de compatibilité kType↔produit.
 *
 * À lancer UNE FOIS après la migration 20260620120000_add_product_ktype_override.
 *
 * Usage :
 *   DATABASE_URL=<prod-url> npx tsx scripts/seed-ktype-overrides.ts
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma  = new PrismaClient({ adapter });

const OVERRIDES: Array<{
  sku:         string;
  kTypeNumber: number;
  status:      'compatible' | 'incompatible';
  note:        string;
}> = [
  {
    sku:         '32860',
    kTypeNumber: 30942,
    status:      'compatible',
    note:        'Gap TecDoc confirmé : FT56322 (legacyId=761257965, OEM A0032309011) ' +
                 'lié à kType 30942 via getLinkageTargets mais absent de getArticles. ' +
                 'Compatibilité validée indépendamment via catalogue Auto-Doc. ' +
                 'Signalé à TecAlliance — 2026-06-20.',
  },
];

async function main() {
  console.log(`\n Seed ProductKtypeOverride — ${OVERRIDES.length} entrée(s)\n`);

  for (const entry of OVERRIDES) {
    const product = await prisma.product.findUnique({
      where:  { sku: entry.sku },
      select: { id: true, title: true },
    });

    if (!product) {
      console.error(`  [SKIP] SKU "${entry.sku}" introuvable en DB`);
      continue;
    }

    const result = await prisma.productKtypeOverride.upsert({
      where:  { productId_kTypeNumber: { productId: product.id, kTypeNumber: entry.kTypeNumber } },
      update: { status: entry.status, note: entry.note },
      create: { productId: product.id, kTypeNumber: entry.kTypeNumber, status: entry.status, note: entry.note },
    });

    console.log(`  [OK] SKU ${entry.sku} (id=${product.id}) → kType ${entry.kTypeNumber} → ${entry.status}`);
    console.log(`       "${product.title}"`);
    console.log(`       note: ${entry.note.slice(0, 80)}…`);
    console.log(`       DB id=${result.id}`);
  }

  console.log('\nSeed terminé.\n');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
