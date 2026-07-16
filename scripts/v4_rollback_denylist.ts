/**
 * Симетричний rollback overrides triage: видаляє ЛИШЕ записи з тегами note триаж-партій
 * (triage-t2dur / triage-andrij / statuquo-*) — нічого іншого (FM834-allowlist та старі override недоторкані).
 * DRY-RUN за замовчуванням. `--apply` — реальне видалення. `--source=t2dur|andrij|statuquo` — націлити партію.
 *
 *   Перегляд:  npx tsx scripts/v4_rollback_denylist.ts
 *   Відкат:    DATABASE_URL=<PROD> npx tsx scripts/v4_rollback_denylist.ts --apply
 */
import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

// симетричний rollback: за замовчуванням denylist+allowlist з тегами; --source=t2dur|andrij|statuquo для націлення
// префікси (без дати) → відкат ловить УСІ партії будь-якої дати (2026-07-14, 2026-07-15, …)
const PREFIXES = ['triage-t2dur-', 'triage-card-', 'triage-andrij-', 'statuquo-pending-andrij-', 'equivalence-oe-'];
const srcArg = (process.argv.find(a => a.startsWith('--source=')) || '').split('=')[1];
const TARGET_PREFIXES = srcArg ? PREFIXES.filter(n => n.includes(srcArg)) : PREFIXES;
const APPLY = process.argv.includes('--apply');

if (!process.env.DATABASE_URL) {
  try {
    for (const ln of readFileSync('.env', 'utf8').split('\n')) {
      const m = ln.match(/^\s*DATABASE_URL\s*=\s*(.+?)\s*$/);
      if (m) { process.env.DATABASE_URL = m[1].replace(/^["']|["']$/g, ''); break; }
    }
  } catch { /* .env відсутній */ }
}
const rawUrl = process.env.DATABASE_URL || '';
if (!rawUrl) { console.error('⛔ DATABASE_URL absent (ni env, ni .env).'); process.exit(2); }
const u = new URL(rawUrl);
const HOST = u.hostname, DB = u.pathname.replace('/', '');
const isLocal = ['localhost', '127.0.0.1'].includes(HOST);
const clean = rawUrl.replace(/[?&]sslmode=[^&]*/g, '');
const adapter = new PrismaPg(isLocal ? { connectionString: clean } : { connectionString: clean, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log(`\n[garde-fou] DB host=${HOST}  db=${DB}  local=${isLocal}  mode=${APPLY ? 'APPLY' : 'DRY-RUN'}`);
  if (APPLY && isLocal) {
    console.error('⛔ REFUS : --apply sur localhost interdit (symétrie avec v4_apply_denylist).');
    process.exit(2);
  }
  const CONFIRM_SUFFIX = ' + confirmé ANDRIJ 2026-07-14';
  const EQUIV_SUFFIX = ' + equivalence-oe-2026-07-16';
  const where = { OR: TARGET_PREFIXES.map(p => ({ note: { startsWith: p } })) };   // за префіксом note (усі дати, усі статуси)
  const targets = await prisma.productKtypeOverride.findMany({ where, select: { id: true, note: true } });
  const byNote: Record<string, number> = {};
  for (const t of targets) byNote[t.note ?? '∅'] = (byNote[t.note ?? '∅'] || 0) + 1;
  // note конвергенції для відкату (наявний override, у якому ми трасували подвійне джерело)
  const converged = await prisma.productKtypeOverride.findMany({
    where: { note: { endsWith: CONFIRM_SUFFIX } }, select: { id: true, productId: true, kTypeNumber: true, note: true },
  });
  // re-notation équivalence-oe : ne réverter que si on cible equivalence SANS aussi cibler statuquo (sinon ces entrées
  // statuquo sont déjà supprimées par le deleteMany → pas de trace à retirer).
  const equivTargeted = TARGET_PREFIXES.includes('equivalence-oe-') && !TARGET_PREFIXES.includes('statuquo-pending-andrij-');
  const equivRenoted = equivTargeted
    ? await prisma.productKtypeOverride.findMany({ where: { note: { endsWith: EQUIV_SUFFIX } }, select: { id: true, note: true } })
    : [];
  console.log(`[rollback] ${targets.length} override tagués à supprimer ` + JSON.stringify(byNote));
  console.log(`[rollback] ${converged.length} note(s) de convergence à réverter (retrait « ${CONFIRM_SUFFIX.trim()} »)`);
  console.log(`[rollback] ${equivRenoted.length} note(s) équiv-oe à réverter (retrait « ${EQUIV_SUFFIX.trim()} », statuquo d'origine préservé)`);
  if (APPLY) {
    const r = await prisma.productKtypeOverride.deleteMany({ where });
    for (const c of converged) {
      await prisma.productKtypeOverride.update({ where: { id: c.id }, data: { note: (c.note ?? '').slice(0, -CONFIRM_SUFFIX.length) } });
    }
    for (const c of equivRenoted) {
      await prisma.productKtypeOverride.update({ where: { id: c.id }, data: { note: (c.note ?? '').slice(0, -EQUIV_SUFFIX.length) } });
    }
    console.log(`  ✅ supprimés : ${r.count} · notes convergence révertées : ${converged.length} · notes équiv-oe révertées : ${equivRenoted.length}`);
  } else {
    console.log('  → DRY-RUN : aucune suppression. Relancer avec --apply (et DATABASE_URL=prod).');
  }
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
