/**
 * READ-ONLY: для кожної пари (ref,kType) із заданого CSV опитує прод і знаходить ті, що ВЖЕ мають
 * override `incompatible` (будь-яке джерело). Пише audit_logs/triage/prod_incompatible.json.
 * Правило: «будь-яка пара, вже incompatible у проді, виключається зі statu-quo allowlist».
 *   Використання: DATABASE_URL=<prod> npx tsx scripts/v4_prod_check_incompatible.ts <csv>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const CSV = process.argv.find(a => a.endsWith('.csv'))!;
const rawUrl = process.env.DATABASE_URL || '';
const isLocal = ['localhost', '127.0.0.1'].includes(new URL(rawUrl).hostname);
const clean = rawUrl.replace(/[?&]sslmode=[^&]*/g, '');
const adapter = new PrismaPg(isLocal ? { connectionString: clean } : { connectionString: clean, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log(`[garde-fou] host=${new URL(rawUrl).hostname} (READ-ONLY) · csv=${CSV}`);
  const rows = readFileSync(CSV, 'utf8').trim().split('\n').slice(1).map(l => { const c = l.split(','); return { ref: c[0], kt: parseInt(c[2], 10) }; });
  const incompatible: Array<{ ref: string; ktype: number; productId: number; note: string }> = [];
  let checked = 0;
  for (const { ref, kt } of rows) {
    const prods = await prisma.product.findMany({ where: { OR: [{ sku: ref }, { code: ref }, { crossCode: ref }] }, select: { id: true } });
    for (const pr of prods) {
      const ov = await prisma.productKtypeOverride.findUnique({ where: { productId_kTypeNumber: { productId: pr.id, kTypeNumber: kt } }, select: { status: true, note: true } });
      if (ov?.status === 'incompatible') incompatible.push({ ref, ktype: kt, productId: pr.id, note: ov.note ?? '' });
    }
    if (++checked % 80 === 0) console.log(`  … ${checked}/${rows.length}`);
  }
  writeFileSync('audit_logs/triage/prod_incompatible.json', JSON.stringify(incompatible, null, 2));
  console.log(`\n${incompatible.length} paire(s) DÉJÀ incompatible en prod (à exclure de l'allowlist) :`);
  for (const x of incompatible) console.log(`  ${x.ref}·kt${x.ktype} (id ${x.productId}) → ${x.note.slice(0, 60)}`);
  await prisma.$disconnect();
}
main().catch(async e => { console.error(e); await prisma.$disconnect(); process.exit(1); });
