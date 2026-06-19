import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma  = new PrismaClient({ adapter });
const DRY_RUN = !process.argv.includes('--apply');

async function main() {
  const c = await prisma.category.findFirst({
    where:  { slug: 'condenseur-de-clim' },
    select: { id: true, name: true, slug: true },
  });

  if (!c) { console.log('❌ Aucune catégorie avec slug="condenseur-de-clim" trouvée.'); return; }

  console.log(`${DRY_RUN ? '[DRY-RUN] ' : ''}Catégorie trouvée :`);
  console.log(`  id   : ${c.id}`);
  console.log(`  name : "${c.name}"`);
  console.log(`  AVANT : "${c.slug}"`);
  console.log(`  APRÈS : "condenseur-de-climatisation"`);

  if (DRY_RUN) { console.log('\n→ Mode dry-run. Relancez avec --apply pour appliquer.'); return; }

  await prisma.category.update({ where: { id: c.id }, data: { slug: 'condenseur-de-climatisation' } });
  console.log(`\n✅ [id=${c.id}] "${c.slug}" → "condenseur-de-climatisation"`);
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
