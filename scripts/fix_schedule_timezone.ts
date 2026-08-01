/**
 * Виправлення зсунутих дат у таблиці Schedule.
 *
 * До фіксу онлайн-записи збиралися на сервері (UTC на DigitalOcean), тому
 * збережений момент має настінний час, який клієнт ніколи не обирав. Скрипт
 * перечитує настінний час запису у вихідній таймзоні (--from-tz), за потреби
 * зсуває календарний день (--shift-days) і зберігає той самий настінний час
 * уже як час майстерні (Europe/Paris).
 *
 * DRY-RUN за замовчуванням. УВАГА: операція не ідемпотентна — повторний запуск
 * з --apply зсуне ті самі записи ще раз. Спочатку перегляньте звіт.
 *
 *   Перегляд онлайн-записів (зламані сервером, клієнт був у UTC+X):
 *     npx tsx scripts/fix_schedule_timezone.ts
 *
 *   Застосування:
 *     npx tsx scripts/fix_schedule_timezone.ts --apply
 *
 *   Записи, створені адміном у своїй таймзоні (настінний час зберігаємо):
 *     npx tsx scripts/fix_schedule_timezone.ts --source=manual --from-tz=Europe/Kyiv --shift-days=0
 *
 *   Лише записи, що ще не відбулися:
 *     npx tsx scripts/fix_schedule_timezone.ts --source=all --future
 *
 *   Точковий список записів:
 *     npx tsx scripts/fix_schedule_timezone.ts --ids=12,13 --apply
 */
import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import {
  BUSINESS_TIME_ZONE,
  fromZonedWallClock,
  toZonedWallClock,
} from '../utils/common/business-time.utils';

type Source = 'online' | 'manual' | 'all';

function readFlag(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

const APPLY = process.argv.includes('--apply');
const FUTURE_ONLY = process.argv.includes('--future');
const SOURCE = (readFlag('source') ?? 'online') as Source;
const FROM_TIME_ZONE = readFlag('from-tz') ?? 'UTC';
const SHIFT_DAYS = Number(readFlag('shift-days') ?? (SOURCE === 'online' ? 1 : 0));
const IDS = readFlag('ids')
  ?.split(',')
  .map((id) => Number(id.trim()))
  .filter((id) => Number.isInteger(id));

if (!['online', 'manual', 'all'].includes(SOURCE)) {
  console.error(`⛔ --source має бути online | manual | all (отримано: ${SOURCE})`);
  process.exit(2);
}

if (!Number.isInteger(SHIFT_DAYS)) {
  console.error('⛔ --shift-days має бути цілим числом');
  process.exit(2);
}

// tsx не завантажує .env автоматично — читаємо DATABASE_URL вручну, якщо не заданий у середовищі
if (!process.env.DATABASE_URL) {
  try {
    for (const line of readFileSync('.env', 'utf8').split('\n')) {
      const match = line.match(/^\s*DATABASE_URL\s*=\s*(.+?)\s*$/);
      if (match) {
        process.env.DATABASE_URL = match[1].replace(/^["']|["']$/g, '');
        break;
      }
    }
  } catch {
    /* .env відсутній → помилка нижче */
  }
}

const rawUrl = process.env.DATABASE_URL || '';
if (!rawUrl) {
  console.error('⛔ DATABASE_URL absent (ni env, ni .env).');
  process.exit(2);
}

const url = new URL(rawUrl);
const HOST = url.hostname;
const DB = url.pathname.replace('/', '');
const isLocal = ['localhost', '127.0.0.1'].includes(HOST);

const connectionString = rawUrl.replace(/[?&]sslmode=[^&]*/g, '');
const adapter = new PrismaPg(
  isLocal ? { connectionString } : { connectionString, ssl: { rejectUnauthorized: false } },
);
const prisma = new PrismaClient({ adapter });

const displayFormatter = new Intl.DateTimeFormat('uk-UA', {
  timeZone: BUSINESS_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

function reinterpret(instant: Date): Date {
  const wallClock = toZonedWallClock(instant, FROM_TIME_ZONE);
  wallClock.setDate(wallClock.getDate() + SHIFT_DAYS);
  return fromZonedWallClock(wallClock, BUSINESS_TIME_ZONE);
}

async function main() {
  console.log(`\n[garde-fou] DB host=${HOST}  db=${DB}  local=${isLocal}  mode=${APPLY ? 'APPLY' : 'DRY-RUN'}`);
  console.log(
    `[params] source=${SOURCE}  from-tz=${FROM_TIME_ZONE}  shift-days=${SHIFT_DAYS}  target-tz=${BUSINESS_TIME_ZONE}` +
      (FUTURE_ONLY ? '  future-only' : '') +
      (IDS ? `  ids=${IDS.join(',')}` : ''),
  );

  const schedules = await prisma.schedule.findMany({
    where: {
      ...(IDS ? { id: { in: IDS } } : {}),
      ...(SOURCE === 'online' ? { serviceTypeId: { not: null } } : {}),
      ...(SOURCE === 'manual' ? { serviceTypeId: null } : {}),
      ...(FUTURE_ONLY ? { startDate: { gte: new Date() } } : {}),
    },
    orderBy: { id: 'asc' },
  });

  if (schedules.length === 0) {
    console.log('\nЖодного запису не знайдено — нічого робити.');
    return;
  }

  console.log(`\n${schedules.length} запис(ів):\n`);

  const updates = schedules.map((schedule) => {
    const startDate = reinterpret(schedule.startDate);
    const endDate = new Date(
      startDate.getTime() + (schedule.endDate.getTime() - schedule.startDate.getTime()),
    );

    console.log(
      [
        `#${schedule.id}`.padEnd(6),
        schedule.serviceTypeId !== null ? 'онлайн' : 'вручну',
        `${schedule.name} (${schedule.carNumber})`.padEnd(32),
        `зараз: ${displayFormatter.format(schedule.startDate)}`,
        `→ стане: ${displayFormatter.format(startDate)}`,
        `[${schedule.startDate.toISOString()} → ${startDate.toISOString()}]`,
      ].join('  '),
    );

    return { id: schedule.id, startDate, endDate };
  });

  if (!APPLY) {
    console.log('\nDRY-RUN — нічого не записано. Додайте --apply, щоб застосувати.');
    return;
  }

  await prisma.$transaction(
    updates.map(({ id, startDate, endDate }) =>
      prisma.schedule.update({ where: { id }, data: { startDate, endDate } }),
    ),
  );

  console.log(`\n✅ Оновлено ${updates.length} запис(ів).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
