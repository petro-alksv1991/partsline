import type { NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { randomUUID } from 'node:crypto';
import { getServerSession } from 'next-auth';
import { Prisma, Role } from '@prisma/client';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const GUEST_DAILY_LIMIT = 3;
export const USER_DAILY_LIMIT  = 10;
/** Спільний на всіх гостей (сайт + мобільний API) ліміт реальних викликів VIS за добу UTC. */
export const GUEST_VIS_DAILY_LIMIT = 50;

const GUEST_VIS_KEY = 'vis:guest';

const GUEST_COOKIE = 'pl_guest_id';
const GUEST_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || req.headers.get('x-real-ip')?.trim() || 'unknown';
}

/** Повертає анонімний ID гостя з cookie; якщо його немає або він підроблений — видає новий. */
async function guestId(): Promise<string> {
  const store   = await cookies();
  const current = store.get(GUEST_COOKIE)?.value;
  if (current && UUID_RE.test(current)) return current;

  const id = randomUUID();
  store.set(GUEST_COOKIE, id, {
    httpOnly: true,
    sameSite: 'lax',
    secure:   process.env.NODE_ENV === 'production',
    path:     '/',
    maxAge:   GUEST_COOKIE_MAX_AGE,
  });
  return id;
}

/**
 * Атомарно рахує спробу пошуку за плакою/VIN і повідомляє, чи вкладається вона в денний ліміт.
 * Адміни без ліміту, але їхні пошуки теж записуються — для статистики в /admin/users.
 * Зареєстровані рахуються за id користувача. Гості — одночасно за IP і за cookie:
 * блокуємо, якщо перевищено будь-який із лічильників, щоб зміна мережі чи очищення cookie
 * поодинці не скидали квоту.
 */
export async function consumeVehicleSearchQuota(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId  = session?.user?.id;
  const isAdmin = !!userId && session?.user?.role === Role.ADMIN;

  const keys  = userId
    ? [`user:${userId}`]
    : [`ip:${clientIp(req)}`, `guest:${await guestId()}`];
  const limit = isAdmin ? Infinity : userId ? USER_DAILY_LIMIT : GUEST_DAILY_LIMIT;
  const day   = new Date(new Date().toISOString().slice(0, 10));

  const values = Prisma.join(keys.map(key => Prisma.sql`(${key}, ${day}::date, 1)`));
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "VehicleSearchQuota" ("key", "day", "count")
    VALUES ${values}
    ON CONFLICT ("key", "day") DO UPDATE SET "count" = "VehicleSearchQuota"."count" + 1
    RETURNING "count"
  `;
  const used = Math.max(0, ...rows.map(r => Number(r.count)));

  return { allowed: used <= limit, limit, used, guest: !userId };
}

/**
 * Атомарно резервує один виклик VIS зі спільного денного ліміту гостей. false — ліміт вичерпано.
 * Не залежить від IP, cookie чи ID пристрою, тому їх зміна ліміт не обходить.
 * Викликати лише після промаху кешу, безпосередньо перед зверненням до VIS.
 */
export async function reserveGuestVisCall(): Promise<boolean> {
  const day = new Date(new Date().toISOString().slice(0, 10));
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "VehicleSearchQuota" ("key", "day", "count")
    VALUES (${GUEST_VIS_KEY}, ${day}::date, 1)
    ON CONFLICT ("key", "day") DO UPDATE SET "count" = "VehicleSearchQuota"."count" + 1
    WHERE "VehicleSearchQuota"."count" < ${GUEST_VIS_DAILY_LIMIT}
    RETURNING "count"
  `;
  return rows.length > 0;
}
