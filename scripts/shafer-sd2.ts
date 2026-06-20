import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });
function sc(t: string) { return t.replace(/ ?[-–] ?[Ss]ha[fä]er.*$/i, '').trim(); }

async function main() {
  const all = await prisma.product.findMany({
    where: { categoryId: 143, isActive: true },
    select: { id: true, title: true, code: true, description: true, crossCode: true },
  });

  const sd = all.filter(p => sc(p.title).match(/^SD[^A-Za-z]/));
  
  // For each SD product, show ALL crossCode lines (not just MANNOL)
  // to find additional signals
  console.log('══ SD PRODUITS — CROSSCODE COMPLET + DESCRIPTION ══\n');
  for (const p of sd) {
    const code = sc(p.title);
    const cc = (p.crossCode ?? '').split(/[\r\n,]+/).filter(Boolean).map(l => l.trim()).filter(Boolean);
    const mannol = cc.filter(l => l.toUpperCase().startsWith('MANNOL') || l.toUpperCase().startsWith('SCT'));
    const others = cc.filter(l => !l.toUpperCase().startsWith('MANNOL') && !l.toUpperCase().startsWith('SCT')).slice(0, 3);
    const desc = p.description ? p.description.slice(0, 120) : '';
    console.log(`${code}:`);
    console.log(`  MANNOL: ${mannol.join(' | ') || '(vide)'}`);
    if (others.length > 0) console.log(`  Autres: ${others.join(' | ')}`);
    if (desc) console.log(`  Desc: ${desc}`);
    console.log();
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
