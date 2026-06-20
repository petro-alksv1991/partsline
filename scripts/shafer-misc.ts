import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });
function sc(t: string) { return t.replace(/ ?[-–] ?[Ss]ha[fä]er.*$/i, '').trim(); }

const IDS = [1737,984,1678,1507,1687,1949,3580,3395,2801,1283,1404,1276,1446,1872];

async function main() {
  const prods = await prisma.product.findMany({
    where: { id: { in: IDS } },
    select: { id: true, title: true, crossCode: true },
  });
  const KNOWN = new Set(['FAG','SKF','SNR','TRW','TEXTAR','BREMBO','ATE','MANN-FILTER','KNECHT',
    'HENGST FILTER','VALEO','DELPHI','MAHLE','NRF','NISSENS','FEBI','VAICO','LEMFOERDER',
    'MEYLE','KYB','SACHS','MONROE','GATES','CONTINENTAL','INA','IHK']);
  for (const p of prods) {
    const code = sc(p.title);
    const cc = (p.crossCode ?? '').split(/[\r\n,]+/).filter(Boolean);
    const known = cc.filter(l => {
      const b = l.split(':')[0]?.trim().toUpperCase();
      return b && KNOWN.has(b);
    }).slice(0, 4);
    console.log(`[id=${p.id}] ${code}`);
    console.log(`  → ${known.join(' | ') || cc.slice(0,3).join(' | ') || '(vide)'}`);
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
