/**
 * Перевірка лічильників overrides у ПРОДІ (READ-ONLY). Виявляє ВТРАТУ overrides (масове очищення таблиці,
 * перезапис імпортом). Семантика ПОРОГУ : FAIL якщо denylist < DENY_MIN, allowlist < ALLOW_MIN, або FM834 != 1
 * (додавання overrides — OK ; лише зменшення = тривога). Пороги за замовч. 333/308/1 (стан 2026-07-15).
 *
 * ⚠ Прод-БД має IP-whitelist на egress → з GitHub-раннера НЕДОСЯЖНА. Тому цей чек = РУЧНИЙ / з whitelisted-контексту
 * (машина користувача, консоль DO). У CI поведінкову цілісність overrides перевіряє v4_live_sonde.py (FP зникли →
 * denylist діє). Якщо БД недосяжна за таймаут → SKIP (exit 0), а не FAIL (щоб не ламати опційний CI-крок).
 *
 *   DATABASE_URL=<PROD> npx tsx scripts/v4_override_counts.ts [denyMin] [allowMin]
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const DENY_MIN = parseInt(process.argv[2] ?? '1149', 10);   // 333 + 816 verrous trafic (2 SA182 ambigus non appliqués)
const ALLOW_MIN = parseInt(process.argv[3] ?? '308', 10);
const raw = process.env.DATABASE_URL || '';
if (!raw) { console.error('⛔ DATABASE_URL absent.'); process.exit(2); }
const u = new URL(raw);
const HOST = u.hostname, DB = u.pathname.replace('/', '');
const isLocal = ['localhost', '127.0.0.1'].includes(HOST);
const clean = raw.replace(/[?&]sslmode=[^&]*/g, '');
const adapter = new PrismaPg(isLocal ? { connectionString: clean } : { connectionString: clean, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log(`[garde-fou] host=${HOST} db=${DB} (READ-ONLY) · seuils deny≥${DENY_MIN} allow≥${ALLOW_MIN} fm834=1`);
  const deny = await prisma.productKtypeOverride.count({ where: { OR: [{ note: { startsWith: 'triage-t2dur-' } }, { note: { startsWith: 'triage-andrij-' } }, { note: { startsWith: 'triage-card-' } }] } });
  const allow = await prisma.productKtypeOverride.count({ where: { OR: [{ note: { startsWith: 'statuquo-' } }, { note: { startsWith: 'equivalence-oe-' } }] } });
  const fm = await prisma.productKtypeOverride.count({ where: { note: { contains: 'FM834' } } });
  console.log(`  denylist=${deny}  allowlist=${allow}  FM834=${fm}`);
  const fail = deny < DENY_MIN || allow < ALLOW_MIN || fm !== 1;
  console.log(fail ? '  ❌ FAIL — perte d’overrides détectée (ou FM834 modifié)' : '  ✅ OK — overrides intacts');
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
// Недосяжна БД (IP не в whitelist / таймаут) → SKIP, НЕ fail (сумісність з опційним CI-кроком).
main().catch(async (e) => {
  console.error(`  ⚠ SKIP — БД недосяжна (${String(e?.message || e).slice(0, 70)}) · IP whitelisted ? Behavioral = v4_live_sonde.py`);
  try { await prisma.$disconnect(); } catch { /* */ }
  process.exit(0);
});
