import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });

async function main() {
  const all = await prisma.product.findMany({
    where: { categoryId: 143, isActive: true },
    select: { id: true, title: true, sku: true, code: true, crossCode: true },
  });
  console.log(`\nTOTAL actifs categoryId=143: ${all.length}\n`);

  // Random sample of 30
  const shuffled = [...all].sort(() => Math.random() - 0.5).slice(0, 30);
  console.log('══ ÉCHANTILLON 30 produits (titre complet) ══');
  for (const p of shuffled) {
    console.log(`  [id=${p.id}] sku=${p.sku ?? '-'} | ${p.title}`);
  }

  // SKU prefix analysis
  console.log('\n══ ANALYSE PRÉFIXES SKU ══');
  const prefixCounts = new Map<string, number>();
  for (const p of all) {
    if (!p.sku) continue;
    // Take first 2 chars
    const pre2 = p.sku.slice(0, 2).toUpperCase();
    const pre3 = p.sku.slice(0, 3).toUpperCase();
    prefixCounts.set(pre3, (prefixCounts.get(pre3) ?? 0) + 1);
  }
  const sorted = [...prefixCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30);
  for (const [k, v] of sorted) console.log(`  ${k}: ${v}`);

  // No-SKU count
  const noSku = all.filter(p => !p.sku).length;
  console.log(`  [sans SKU]: ${noSku}`);

  // CrossCode brand keys
  console.log('\n══ MARQUES DANS CROSSCODE (top 20) ══');
  const brandCounts = new Map<string, number>();
  for (const p of all) {
    if (!p.crossCode) continue;
    for (const line of p.crossCode.split(/[\r\n]+/)) {
      const colon = line.indexOf(':');
      if (colon < 2) continue;
      const key = line.slice(0, colon).trim().toUpperCase();
      if (key.length >= 2 && key.length <= 20 && !key.includes(' ')) {
        brandCounts.set(key, (brandCounts.get(key) ?? 0) + 1);
      }
    }
  }
  const brandSorted = [...brandCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);
  for (const [k, v] of brandSorted) console.log(`  ${k}: ${v} produits`);

  // Title keyword frequency
  console.log('\n══ MOTS-CLÉS DANS TITRES (fréquence, pour déduire catégories) ══');
  const wordCounts = new Map<string, number>();
  const stopwords = new Set(['de', 'du', 'la', 'le', 'les', 'des', 'et', 'en', 'un', 'une', 'au', 'pour', 'à', 'shafer', 'shäfer', 'sh', 'par', 'sur', 'avec', 'a', 'l', 'd', 'mb', 'bmw', 'vw', 'w', 'c', 'e', 'b', 'g', 'x', 'f', 'r', 'q', 's', 't', 'n', 'p', 'm', 'k', 'j', 'i', 'h', 'z', 'y', 'u', 'o', 'v', 'l\'']);
  for (const p of all) {
    const words = p.title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !stopwords.has(w) && !/^\d+$/.test(w));
    for (const w of words) wordCounts.set(w, (wordCounts.get(w) ?? 0) + 1);
  }
  const wordSorted = [...wordCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40);
  for (const [k, v] of wordSorted) console.log(`  "${k}": ${v}`);
}
main().catch(console.error).finally(() => prisma.$disconnect());
