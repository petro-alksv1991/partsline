import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });

async function main() {
  const all = await prisma.product.findMany({
    where: { categoryId: 143, isActive: true },
    select: { id: true, title: true, sku: true, code: true, crossCode: true },
  });

  // The actual Shafer code is the part before " - Shafer" in the title (or the `code` field)
  // Let's check what `code` field contains
  const sample5 = all.slice(0, 5);
  console.log('══ CODE FIELD vs TITLE ══');
  for (const p of sample5) {
    console.log(`  title="${p.title}" | code="${p.code}"`);
  }

  // Extract Shafer code = everything before " - Shafer" or " - Shäfer" in title
  function shaferCode(p: typeof all[0]): string {
    return p.title.replace(/ ?[-–] ?[Ss]ha[fä]er.*$/i, '').trim();
  }

  // Analyze code prefixes (letters only at start)
  console.log('\n══ PRÉFIXES DE CODES SHAFER (lettres initiales, top 30) ══');
  const prefixCounts = new Map<string, number>();
  for (const p of all) {
    const code = shaferCode(p);
    const m = code.match(/^([A-Za-z]+)/);
    if (m) {
      const pre = m[1].toUpperCase();
      prefixCounts.set(pre, (prefixCounts.get(pre) ?? 0) + 1);
    }
  }
  const sorted = [...prefixCounts.entries()].sort((a, b) => b[1] - a[1]);
  for (const [k, v] of sorted) console.log(`  ${k}: ${v} produits`);

  // CrossCode samples for a few prefix types
  console.log('\n══ CROSSCODE EXAMPLES PAR PRÉFIXE ══');
  const prefixExamples: Record<string, typeof all[0][]> = {};
  for (const p of all) {
    const code = shaferCode(p);
    const m = code.match(/^([A-Za-z]+)/);
    if (!m) continue;
    const pre = m[1].toUpperCase();
    if (!prefixExamples[pre]) prefixExamples[pre] = [];
    if (prefixExamples[pre].length < 2) prefixExamples[pre].push(p);
  }
  for (const [pre, examples] of Object.entries(prefixExamples).slice(0, 15)) {
    console.log(`\n  [${pre}]:`);
    for (const e of examples) {
      const cc = (e.crossCode ?? '').split(/[\r\n]+/).filter(Boolean).slice(0, 4).join(' | ');
      console.log(`    ${shaferCode(e)} → crossCode: ${cc || '(vide)'}`);
    }
  }

  // Reverse lookup: find non-Shafer products that crossRef these Shafer codes
  // Pick 10 random Shafer codes and search for them in other products' crossCode
  console.log('\n══ LOOKUP INVERSE — produits non-Shafer qui référencent des codes Shafer ══');
  const shaferCodes = all.slice(0, 50).map(p => shaferCode(p));
  const nonShafer = await prisma.product.findMany({
    where: {
      categoryId: { not: 143 },
      isActive: true,
      crossCode: { not: null },
      OR: shaferCodes.slice(0, 10).map(c => ({ crossCode: { contains: c, mode: 'insensitive' as const } })),
    },
    select: { id: true, title: true, categoryId: true, crossCode: true },
    take: 10,
  });
  if (nonShafer.length === 0) {
    console.log('  → Aucun produit non-Shafer ne référence des codes Shafer dans son crossCode');
  } else {
    for (const p of nonShafer) {
      console.log(`  [categoryId=${p.categoryId}] ${p.title}`);
    }
  }

  // Check if any Shafer product crossCode contains a KNOWN brand's ref
  // that we can match to a product in our catalog with a known category
  // Strategy: take Shafer crossCodes, look for refs of MANN-FILTER, FAG, VAICO, VALEO, SKF
  // then search those refs in our product table to find category
  console.log('\n══ INFÉRENCE CATÉGORIE VIA CROSSCODE — lookup des refs des grandes marques ══');
  const KNOWN_BRANDS = ['FAG', 'VAICO', 'VALEO', 'MANN-FILTER', 'SKF', 'FEBI', 'KNECHT'];
  
  // Collect first known-brand refs from Shafer crossCodes
  type ShaferRef = { shaferCode: string; brand: string; ref: string };
  const shaferRefs: ShaferRef[] = [];
  for (const p of all.slice(0, 200)) {
    if (!p.crossCode) continue;
    for (const line of p.crossCode.split(/[\r\n]+/)) {
      const colon = line.indexOf(':');
      if (colon < 2) continue;
      const brand = line.slice(0, colon).trim().toUpperCase();
      const ref = line.slice(colon + 1).trim();
      if (KNOWN_BRANDS.includes(brand) && ref.length >= 3) {
        shaferRefs.push({ shaferCode: shaferCode(p), brand, ref });
        break; // one per product
      }
    }
  }
  console.log(`  Refs exploitables trouvées (dans 200 premiers produits): ${shaferRefs.length}`);
  
  // Now look up those refs in our product catalog
  const foundCategories: Record<number, { count: number; catId: number; example: string }> = {};
  let matched = 0;
  for (const { shaferCode: sc, brand, ref } of shaferRefs.slice(0, 50)) {
    const found = await prisma.product.findFirst({
      where: {
        categoryId: { not: 143 },
        isActive: true,
        OR: [
          { code: { equals: ref, mode: 'insensitive' } },
          { sku:  { equals: ref, mode: 'insensitive' } },
          { crossCode: { contains: ref, mode: 'insensitive' } },
        ],
      },
      select: { categoryId: true, title: true },
    });
    if (found && found.categoryId) {
      matched++;
      if (!foundCategories[found.categoryId]) foundCategories[found.categoryId] = { count: 0, catId: found.categoryId, example: '' };
      foundCategories[found.categoryId].count++;
      if (!foundCategories[found.categoryId].example) foundCategories[found.categoryId].example = `${sc} → (via ${brand}:${ref}) → ${found.title.slice(0, 50)}`;
    }
  }
  console.log(`  Matchés via crossRef: ${matched}/${Math.min(50, shaferRefs.length)}`);
  for (const [catId, info] of Object.entries(foundCategories)) {
    console.log(`  categoryId=${catId}: ${info.count} → ex: ${info.example}`);
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
