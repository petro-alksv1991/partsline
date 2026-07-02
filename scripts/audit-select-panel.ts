/**
 * ÉTAПА 1 — автоматичний вибір панелі нових kTypes для аудиту.
 * Джерело: VehicleLookupCache prod (реальні консультації клієнтів), ранжування за SUM(lookups).
 * Виключаємо 33 kTypes, ВЖЕ протестовані в QA batch 1+2 (+ 26848, вичерпно перевірений
 * в аудиті компресорів/sku). Беремо топ-20 нових, з пріоритетом на РІЗНОМАНІТТЯ сегментів
 * (марки, ніколи не перевірені: Volvo, Opel, Iveco, Lexus, BMW X3, Audi Q5…).
 * LECTURE SEULE.
 */
import { prisma } from './_audit-lib';
import * as fs from 'fs';

// 33 kTypes вже протестовані (batch1 20 + batch2 14, перетин 108006) — з docs/full-qa-report*.md.
const TESTED = new Set<number>([
  32870, 119579, 29747, 15965, 59067, 106635, 128181, 117840, 15644, 23383, 20418, 31537,
  11200, 7069, 136030, 132326, 3741, 733, 132955, 108006,          // batch 1
  119852, 33279, 19977, 19255, 55337, 138701, 113674, 19050, 11130, 28507, 59730, 108851, 152503, // batch 2
]);
// Вичерпно перевірений поза QA-панеллю (аудит компресорів + sku/троncature) → теж виключаємо.
const ALREADY_AUDITED = new Set<number>([26848]);

async function main() {
  const rows = await prisma.$queryRawUnsafe<Array<{ kTypeNumber: number; mfrName: string; carName: string; plates: bigint; lk: bigint }>>(
    `SELECT "kTypeNumber","mfrName","carName", COUNT(*) plates, SUM("lookups") lk
     FROM "VehicleLookupCache" GROUP BY "kTypeNumber","mfrName","carName" ORDER BY lk DESC`,
  );
  const fresh = rows.filter(r => !TESTED.has(r.kTypeNumber) && !ALREADY_AUDITED.has(r.kTypeNumber));

  // Сегмент для контролю різноманіття (перша нова марка/тип).
  const seg = (mfr: string, car: string) => {
    const s = `${mfr} ${car}`.toLowerCase();
    if (/volvo/.test(s)) return 'Volvo (нова марка)';
    if (/lexus/.test(s)) return 'Lexus (нова марка)';
    if (/iveco/.test(s)) return 'Iveco (нова марка, LCV)';
    if (/opel/.test(s)) return 'Opel (нова марка)';
    if (/\bx3\b|\bq5\b|xc60|\brx\b|rav|3008.*suv|tiguan/.test(s)) return 'SUV/premium';
    if (/jumper|trafic|vivaro|daily|sprinter|master|ducato|transit|berlingo|partner|expert/.test(s)) return 'LCV/утилітарний';
    if (/touran|zafira|scénic|scenic|verso|picasso|doblo/.test(s)) return 'MPV/мінівен';
    return 'інше';
  };

  // Беремо топ-20 за трафіком, гарантуючи ≥1 на сегмент раніше.
  const picked: typeof fresh = [];
  const segCount = new Map<string, number>();
  for (const r of fresh) {
    const s = seg(r.mfrName, r.carName);
    // спершу диверсифікуємо: не більше 3 на «SUV/premium», щоб не з'їсти всю панель
    if ((segCount.get(s) ?? 0) >= 4 && picked.length < 20) continue;
    picked.push(r); segCount.set(s, (segCount.get(s) ?? 0) + 1);
    if (picked.length >= 20) break;
  }

  console.log(`Cache: ${rows.length} groupes | fresh (hors 33 testés + 26848): ${fresh.length} | panel retenu: ${picked.length}\n`);
  console.log('kType | lookups | segment | véhicule');
  for (const r of picked) console.log(`${r.kTypeNumber} | lk=${Number(r.lk)} | ${seg(r.mfrName, r.carName)} | ${r.mfrName} ${r.carName}`);

  const panel = picked.map(r => ({ kt: r.kTypeNumber, label: `${r.mfrName} ${r.carName}`.replace(/\s+/g, ' ').trim(), lookups: Number(r.lk), segment: seg(r.mfrName, r.carName) }));
  fs.writeFileSync('docs/.panel-batch3.json', JSON.stringify(panel, null, 2));
  // Формат для вставки у full-qa-validation.ts (BATCH3_FIXED).
  console.log('\n// BATCH3_FIXED (à coller) :');
  for (const p of panel) console.log(`  [${p.kt}, '${p.label} (cache ×${p.lookups})'],`);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
