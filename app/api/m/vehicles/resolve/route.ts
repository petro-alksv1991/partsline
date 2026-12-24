import type { NextRequest } from 'next/server';
import type { VehicleIdentifierType } from '@prisma/client';
import { Prisma, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { normalizePlate, plateUsesVis, resolvePlate, resolveVin, VISError } from '@/lib/vis';
import { readVehicleOemSet } from '@/lib/matching/vehicle-oem-cache';
import { GUEST_DAILY_LIMIT, reserveGuestVisCall, USER_DAILY_LIMIT } from '@/lib/vehicle-search-quota';
import { getMobileUser, type MobileUser } from '@/lib/mobile/auth';
import { errorMessage, fail, ok } from '@/lib/mobile/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || req.headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * Та сама денна квота, що на сайті (lib/vehicle-search-quota.ts), у тій самій таблиці.
 * Замість cookie гостя — ID пристрою з заголовка X-Device-Id.
 */
async function consumeQuota(req: NextRequest, user: MobileUser | null) {
  const deviceId = req.headers.get('x-device-id') ?? '';
  const keys = user
    ? [`user:${user.id}`]
    : [`ip:${clientIp(req)}`, ...(UUID_RE.test(deviceId) ? [`guest:${deviceId.toLowerCase()}`] : [])];
  // Адміни без ліміту, але їхні пошуки теж записуються — для статистики в /admin/users
  const limit = user?.role === Role.ADMIN ? Infinity : user ? USER_DAILY_LIMIT : GUEST_DAILY_LIMIT;
  const day = new Date(new Date().toISOString().slice(0, 10));

  const values = Prisma.join(keys.map((key) => Prisma.sql`(${key}, ${day}::date, 1)`));
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "VehicleSearchQuota" ("key", "day", "count")
    VALUES ${values}
    ON CONFLICT ("key", "day") DO UPDATE SET "count" = "VehicleSearchQuota"."count" + 1
    RETURNING "count"
  `;
  const used = Math.max(0, ...rows.map((r) => Number(r.count)));
  return { allowed: used <= limit, guest: !user };
}

/** Пошук авто за номерним знаком або VIN → kType (як /api/vehicles/resolve). */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const type = sp.get('type');
  const q = sp.get('q')?.trim() ?? '';

  if (!q) return fail('q requis', 400);
  if (type !== 'plate' && type !== 'vin') return fail('type doit être plate ou vin', 400);

  try {
    const user = await getMobileUser(req);
    const quota = await consumeQuota(req, user);
    if (!quota.allowed) {
      return fail(
        quota.guest ? 'Limite dépassée. Pour continuer, inscrivez-vous gratuitement.' : 'Limite dépassée',
        429,
        { limitExceeded: true },
      );
    }

    const key: { type: VehicleIdentifierType; value: string } =
      type === 'plate'
        ? { type: 'PLATE', value: normalizePlate(q) }
        : { type: 'VIN', value: q.replace(/\s/g, '').toUpperCase() };

    const cached = await prisma.vehicleIdentifier.findUnique({ where: { type_value: key } });
    if (cached) {
      prisma.vehicleIdentifier
        .update({ where: { type_value: key }, data: { lookups: { increment: 1 } } })
        .catch(() => {});
      void readVehicleOemSet(cached.kTypeNumber);
      const vin = cached.type === 'VIN' ? cached.value : cached.vin;
      return ok({
        kTypeNumber: cached.kTypeNumber,
        carName: cached.carName,
        mfrName: cached.mfrName,
        ...(vin ? { vin } : {}),
      });
    }

    // Спільний денний ліміт гостей на реальні виклики VIS (захист від масового перебору)
    if (quota.guest && key.type === 'PLATE' && plateUsesVis(key.value) && !(await reserveGuestVisCall())) {
      return fail('Limite dépassée. Pour continuer, inscrivez-vous gratuitement.', 429, { limitExceeded: true });
    }

    const vehicles = key.type === 'PLATE' ? await resolvePlate(key.value) : await resolveVin(key.value);
    if (vehicles.length === 0) return fail('Véhicule introuvable', 404);

    const { kTypeNumber, carName, mfrName, vin, vrm } = vehicles[0];
    const plateVin = key.type === 'PLATE' ? vin ?? null : null;

    prisma.vehicleIdentifier
      .upsert({
        where: { type_value: key },
        update: { kTypeNumber, carName, mfrName, vin: plateVin, lookups: { increment: 1 } },
        create: { ...key, kTypeNumber, carName, mfrName, vin: plateVin },
      })
      .catch((err) => console.error('[VehicleIdentifier write error]', err));

    void readVehicleOemSet(kTypeNumber);
    return ok({
      kTypeNumber,
      carName,
      mfrName,
      ...(vin ? { vin } : {}),
      ...(vrm ? { plate: vrm } : {}),
    });
  } catch (err) {
    if (err instanceof VISError) {
      return fail(err.message, err.statusCode === 404 ? 404 : 502);
    }
    return fail(errorMessage(err), 500);
  }
}
