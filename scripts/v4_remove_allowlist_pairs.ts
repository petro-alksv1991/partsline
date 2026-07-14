/**
 * ЦІЛЬОВЕ вилучення пар зі statu-quo allowlist у проді (рішення Option B: FE33826D/FM921).
 * Видаляє ЛИШЕ override note='statuquo-pending-andrij-2026-07-14' для явних пар (ref,kType) «(b/c)».
 * Не чіпає НІ denylist, НІ FM834, НІ legacy. DRY-RUN за замовчуванням; --apply для виконання.
 * Лог host+db. --apply заборонено на localhost.
 */
import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const NOTE = 'statuquo-pending-andrij-2026-07-14';
const APPLY = process.argv.includes('--apply');
if (!process.env.DATABASE_URL) {
  try { for (const ln of readFileSync('.env', 'utf8').split('\n')) { const m = ln.match(/^\s*DATABASE_URL\s*=\s*(.+?)\s*$/); if (m) { process.env.DATABASE_URL = m[1].replace(/^["']|["']$/g, ''); break; } } } catch {}
}
const rawUrl = process.env.DATABASE_URL || '';
const HOST = new URL(rawUrl).hostname; const isLocal = ['localhost', '127.0.0.1'].includes(HOST);
const clean = rawUrl.replace(/[?&]sslmode=[^&]*/g, '');
const adapter = new PrismaPg(isLocal ? { connectionString: clean } : { connectionString: clean, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log(`\n[garde-fou] host=${HOST} db=${new URL(rawUrl).pathname.slice(1)} local=${isLocal} mode=${APPLY ? 'APPLY' : 'DRY-RUN'}`);
  if (APPLY && isLocal) { console.error('⛔ --apply sur localhost interdit.'); process.exit(2); }
  // Явні пари (b/c) (рішення Option B): FE33826D×3 + FM921×4
  const pairs = [
    { ref: 'FE33826D', kt: 29956 }, { ref: 'FE33826D', kt: 31536 }, { ref: 'FE33826D', kt: 117855 },
    { ref: 'FM921', kt: 29956 }, { ref: 'FM921', kt: 31536 }, { ref: 'FM921', kt: 34725 }, { ref: 'FM921', kt: 117855 },
  ];
  console.log(`[cible] ${pairs.length} paire(s) (b/c) à retirer de l'allowlist :`);
  let removed = 0, notfound = 0;
  for (const { ref, kt } of pairs) {
    // лише sku/code (crossCode = масивне неіндексоване текстове поле → повільний скан/timeout; FE33826D/FM921 — це коди)
    const prods = await prisma.product.findMany({ where: { OR: [{ sku: ref }, { code: ref }] }, select: { id: true } });
    for (const pr of prods) {
      const ov = await prisma.productKtypeOverride.findUnique({ where: { productId_kTypeNumber: { productId: pr.id, kTypeNumber: kt } }, select: { status: true, note: true } });
      if (ov?.note === NOTE && ov.status === 'compatible') {
        console.log(`   ${ref}·kt${kt} (id ${pr.id}) → statuquo compatible ${APPLY ? 'SUPPRIMÉ' : 'à supprimer'}`);
        if (APPLY) await prisma.productKtypeOverride.delete({ where: { productId_kTypeNumber: { productId: pr.id, kTypeNumber: kt } } });
        removed++;
      } else if (ov) {
        console.log(`   ${ref}·kt${kt} (id ${pr.id}) → override ${ov.status}/${(ov.note ?? '').slice(0, 30)} — NON touché (pas statuquo)`);
      } else { notfound++; }
    }
  }
  console.log(`\n  ${APPLY ? 'supprimés' : 'à supprimer'} : ${removed} · sans override statuquo : ${notfound}`);
  await prisma.$disconnect();
}
main().catch(async e => { console.error(e); await prisma.$disconnect(); process.exit(1); });
