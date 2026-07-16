/**
 * Застосування denylist T2-DUR (315 preuves dures dimensionnelles) до productKtypeOverride.
 * DRY-RUN за замовчуванням. `--apply` — реальний запис. `--apply` заборонено на localhost
 * (denylist призначена для PROD; productId локальної dev-БД інші).
 *
 * Гарантії: логувати host+db на старті ; НЕ чіпати наявні override (напр. allowlist FM834) ;
 * тегувати партію note='triage-t2dur-2026-07-14' → симетричний rollback (v4_rollback_denylist.ts).
 *
 *   Перегляд (без запису):  npx tsx scripts/v4_apply_denylist.ts
 *   Реальне застосування:   DATABASE_URL=<PROD> npx tsx scripts/v4_apply_denylist.ts --apply
 */
import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

// note партії за джерелом (симетричний rollback): доказ → note
const NOTE_OF: Record<string, string> = { T2_DUR: 'triage-t2dur-2026-07-14', T2_DUR_COWORK: 'triage-t2dur-cowork-2026-07-14', ANDRIJ: 'triage-andrij-2026-07-14', STATUQUO: 'statuquo-pending-andrij-2026-07-14', EQUIV_OE: 'equivalence-oe-2026-07-14', EQUIV_OE_COWORK: 'equivalence-oe-cowork-2026-07-14' };
const DEFAULT_CSVS = ['docs/DENYLIST_T2DUR_2026-07-14.csv', 'docs/DENYLIST_ANDRIJ_2026-07-14.csv'];
const APPLY = process.argv.includes('--apply');
const CSVS = process.argv.filter(a => a.endsWith('.csv'));
// Рішення користувача 2026-07-14: неоднозначні зняті → denylist ОБИДВА productId на пару (несумісна деталь
// є такою під усіма своїми ідентичностями каталогу; дедуп SKU-178… лишається в backlog, поза scope).
const AMBIGUOUS_MAP: Record<string, number[]> = { 'SA182|2481': [4763, 3019], 'SAK8|31136': [4762, 1187] };
// Конвергенція: конфлікт допустимий ТІЛЬКИ ЯКЩО наявний override вже incompatible (подвійне джерело) → трасуємо note.
const CONFIRM_SUFFIX = ' + confirmé ANDRIJ 2026-07-14';
// Нормалізація ref/code: прибрати роздільники/пробіли, верхній регістр (та сама логіка, що _n() у зонді).
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

// tsx не завантажує .env автоматично — читаємо DATABASE_URL вручну, якщо не заданий у середовищі
if (!process.env.DATABASE_URL) {
  try {
    for (const ln of readFileSync('.env', 'utf8').split('\n')) {
      const m = ln.match(/^\s*DATABASE_URL\s*=\s*(.+?)\s*$/);
      if (m) { process.env.DATABASE_URL = m[1].replace(/^["']|["']$/g, ''); break; }
    }
  } catch { /* .env відсутній → помилка нижче */ }
}
const rawUrl = process.env.DATABASE_URL || '';
if (!rawUrl) { console.error('⛔ DATABASE_URL absent (ni env, ni .env).'); process.exit(2); }
const u = new URL(rawUrl);
const HOST = u.hostname, DB = u.pathname.replace('/', '');
const isLocal = ['localhost', '127.0.0.1'].includes(HOST);

// PROD DO : прибрати sslmode + rejectUnauthorized:false
const clean = rawUrl.replace(/[?&]sslmode=[^&]*/g, '');
const adapter = new PrismaPg(isLocal ? { connectionString: clean } : { connectionString: clean, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });

function parseCsv(): Array<{ ref: string; ktype: number; note: string; src: string }> {
  const files = CSVS.length ? CSVS : DEFAULT_CSVS.filter(f => { try { readFileSync(f); return true; } catch { return false; } });
  const seen = new Set<string>(); const out: Array<{ ref: string; ktype: number; note: string; src: string }> = [];
  for (const CSV of files) {
    // дата note береться з імені CSV (YYYY-MM-DD) → одна логіка для партій різних дат
    const cdate = (CSV.match(/(\d{4}-\d{2}-\d{2})/) || [, '2026-07-14'])[1];
    const lines = readFileSync(CSV, 'utf8').trim().split('\n').slice(1);
    for (const ln of lines) {
      const cols = ln.split(','); const ref = cols[0].trim(); const ktype = parseInt(cols[2], 10);
      const preuve = (cols[6] || 'T2_DUR').trim();
      const key = `${ref}|${ktype}`;
      if (seen.has(key)) continue; seen.add(key);         // дедуп пар (sku,kType) ВСІ джерела разом
      const note = (NOTE_OF[preuve] || `triage-${preuve.toLowerCase()}-2026-07-14`).replace('2026-07-14', cdate);
      out.push({ ref, ktype, note, src: preuve });
    }
  }
  console.log(`[csv] sources : ${files.join(', ')}`);
  return out;
}

async function main() {
  console.log(`\n[garde-fou] DB host=${HOST}  db=${DB}  local=${isLocal}  mode=${APPLY ? 'APPLY' : 'DRY-RUN'}`);
  if (APPLY && isLocal) {
    console.error('⛔ REFUS : --apply sur localhost interdit. La denylist vise la PROD (productId dev ≠ prod).');
    console.error('   Relancez avec DATABASE_URL=<prod DO> npx tsx scripts/v4_apply_denylist.ts --apply');
    process.exit(2);
  }
  const rows = parseCsv();
  console.log(`[csv] ${rows.length} paires (sku,kType) uniques à traiter\n`);

  // НОРМАЛІЗОВАНИЙ індекс sku/code → productIds: усуває розбіжності формату (дефіс/крапка/пробіл/регістр),
  // та сама логіка, що _n() у зонді. Один fetch (без повільного скану crossCode/timeout).
  const normIndex = new Map<string, number[]>();
  {
    const all = await prisma.product.findMany({ select: { id: true, sku: true, code: true } });
    const add = (v: string | null, id: number) => { const k = norm(v ?? ''); if (!k) return; const a = normIndex.get(k) ?? []; if (!a.includes(id)) a.push(id); normIndex.set(k, a); };
    for (const p of all) { add(p.sku, p.id); add(p.code, p.id); }
    console.log(`[index] ${all.length} produits → ${normIndex.size} clés normalisées (sku+code)`);
  }

  const plan = { insert: 0, already: 0, noteUpdated: 0, renoteCompat: 0, conflictBlocking: 0, notfound: 0, ambiguous: 0 };
  const conflicts: string[] = []; const notfound: string[] = []; const ambiguous: string[] = []; const alreadyList: string[] = []; const bySrc: Record<string, number> = {};

  for (const { ref, ktype, note, src } of rows) {
    // розв'язання ref → productId(s). Неоднозначні зняті = явні productId (рішення користувача), інакше нормалізований індекс.
    let productIds: number[];
    const amb = AMBIGUOUS_MAP[`${ref}|${ktype}`];
    if (amb) {
      productIds = amb;
    } else {
      const ids = normIndex.get(norm(ref)) ?? [];
      if (ids.length === 0) { plan.notfound++; notfound.push(`${ref}·kt${ktype}`); continue; }
      if (ids.length > 1) { plan.ambiguous++; ambiguous.push(`${ref}·kt${ktype} (${ids.length} produits: ${ids.join(',')})`); continue; }
      productIds = ids;
    }
    // STATUQUO / EQUIV_OE* = allowlist (compatible); T2_DUR/ANDRIJ = denylist (incompatible)
    const targetStatus: 'compatible' | 'incompatible' = (src === 'STATUQUO' || src.startsWith('EQUIV_OE')) ? 'compatible' : 'incompatible';
    for (const productId of productIds) {
      const existing = await prisma.productKtypeOverride.findUnique({
        where: { productId_kTypeNumber: { productId, kTypeNumber: ktype } }, select: { status: true, note: true },
      });
      if (existing) {
        if (existing.status === targetStatus) {
          plan.already++; alreadyList.push(`${ref}·kt${ktype} (${existing.status}/${(existing.note ?? '∅').slice(0, 40)})`);
          // конвергенція: наявний incompatible override ПОЗА triage → трасуємо подвійне джерело
          if (APPLY && targetStatus === 'incompatible' && existing.note && !existing.note.startsWith('triage-') && !existing.note.includes(CONFIRM_SUFFIX)) {
            await prisma.productKtypeOverride.update({
              where: { productId_kTypeNumber: { productId, kTypeNumber: ktype } }, data: { note: existing.note + CONFIRM_SUFFIX },
            });
            plan.noteUpdated++;
          }
          // re-notation SYMÉTRIQUE compatible : trace équivalence-oe appendée (le statuquo d'origine reste → rollback par préfixe intact)
          if (src.startsWith('EQUIV_OE') && targetStatus === 'compatible' && existing.note && !existing.note.includes(note)) {
            plan.renoteCompat++;   // compté aussi en DRY-RUN (visibilité des re-notes prévues)
            if (APPLY) {
              await prisma.productKtypeOverride.update({
                where: { productId_kTypeNumber: { productId, kTypeNumber: ktype } }, data: { note: existing.note + ' + ' + note },
              });
            }
          }
        } else {
          // протилежний напрям (denylist↔allowlist, або allowlist проти вже наявного FM834) → БЛОКУЮЧИЙ конфлікт, ніколи не перезаписуємо
          plan.conflictBlocking++; conflicts.push(`${ref}·kt${ktype} (cible=${targetStatus}, existant=${existing.status}/${existing.note ?? '∅'})`);
        }
        continue;
      }
      plan.insert++; bySrc[src] = (bySrc[src] || 0) + 1;
      if (APPLY) {
        await prisma.productKtypeOverride.create({
          data: { productId, kTypeNumber: ktype, status: targetStatus, note },
        });
      }
    }
  }

  console.log('── PLAN ' + (APPLY ? '(APPLIQUÉ)' : '(DRY-RUN, aucune écriture)') + ' ──');
  console.log(`  à insérer         : ${plan.insert}  ` + JSON.stringify(bySrc));
  console.log(`  déjà en place     : ${plan.already}` + (APPLY ? `  (notes maj: ${plan.noteUpdated})` : '') + (alreadyList.length ? `\n     ${alreadyList.slice(0, 10).join('\n     ')}` : ''));
  console.log(`  re-notes équiv-oe : ${plan.renoteCompat}  (trace appendée aux allowlist compatibles existantes)`);
  console.log(`  conflits BLOQUANTS: ${plan.conflictBlocking}` + (conflicts.length ? `\n     ${conflicts.slice(0, 20).join('\n     ')}` : ''));
  console.log(`  introuvables      : ${plan.notfound}` + (notfound.length ? `  → ${notfound.slice(0, 8).join(', ')}` : ''));
  console.log(`  ambigus (skip)    : ${plan.ambiguous}` + (ambiguous.length ? `\n     ${ambiguous.slice(0, 10).join('\n     ')}` : ''));
  if (!APPLY) console.log('\n  → Aucune écriture. Relancer avec --apply (et DATABASE_URL=prod) pour appliquer.');
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
