import { NextRequest, NextResponse } from 'next/server';
import type { VehicleIdentifierType } from '@prisma/client';
import { normalizePlate, plateUsesVis, resolvePlate, resolveVin, VISError } from '@/lib/vis';
import { prisma } from '@/lib/prisma';
import { readVehicleOemSet } from '@/lib/matching/vehicle-oem-cache';
import { consumeVehicleSearchQuota, reserveGuestVisCall } from '@/lib/vehicle-search-quota';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const sp   = req.nextUrl.searchParams;
  const type = sp.get('type');
  const q    = sp.get('q')?.trim() ?? '';

  if (!q) return NextResponse.json({ ok: false, error: 'q requis' }, { status: 400 });

  try {
    if (type !== 'plate' && type !== 'vin') {
      return NextResponse.json({ ok: false, error: 'type doit être plate ou vin' }, { status: 400 });
    }

    const quota = await consumeVehicleSearchQuota(req);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: quota.guest
            ? 'Limite dépassée. Pour continuer, inscrivez-vous gratuitement.'
            : 'Limite dépassée',
          limitExceeded: true,
        },
        { status: 429 },
      );
    }

    const key: { type: VehicleIdentifierType; value: string } = type === 'plate'
      ? { type: 'PLATE', value: normalizePlate(q) }
      : { type: 'VIN',   value: q.replace(/\s/g, '').toUpperCase() };

    const cached = await prisma.vehicleIdentifier.findUnique({ where: { type_value: key } });
    if (cached) {
      // Cache HIT для плаки = зекономлений кредит VIS → +1 консультація (неблокуюче, для /visquota)
      prisma.vehicleIdentifier.update({
        where: { type_value: key }, data: { lookups: { increment: 1 } },
      }).catch(() => {});
      void readVehicleOemSet(cached.kTypeNumber);
      const vin = cached.type === 'VIN' ? cached.value : cached.vin;
      return NextResponse.json({
        ok:          true,
        kTypeNumber: cached.kTypeNumber,
        carName:     cached.carName,
        mfrName:     cached.mfrName,
        ...(vin ? { vin } : {}),
      });
    }

    // Спільний денний ліміт гостей на реальні виклики VIS (захист від масового перебору)
    if (quota.guest && key.type === 'PLATE' && plateUsesVis(key.value) && !(await reserveGuestVisCall())) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Limite dépassée. Pour continuer, inscrivez-vous gratuitement.',
          limitExceeded: true,
        },
        { status: 429 },
      );
    }

    const vehicles = key.type === 'PLATE' ? await resolvePlate(key.value) : await resolveVin(key.value);
    if (vehicles.length === 0) {
      return NextResponse.json({ ok: false, error: 'Véhicule introuvable' }, { status: 404 });
    }

    const { kTypeNumber, carName, mfrName, vin, vrm } = vehicles[0];
    const plateVin = key.type === 'PLATE' ? vin ?? null : null;

    // Écriture non-bloquante. create → lookups=1 (1er vrai appel VIS / TecDoc).
    prisma.vehicleIdentifier.upsert({
      where:  { type_value: key },
      update: { kTypeNumber, carName, mfrName, vin: plateVin, lookups: { increment: 1 } },
      create: { ...key, kTypeNumber, carName, mfrName, vin: plateVin },
    }).catch(err => console.error('[VehicleIdentifier write error]', err));

    void readVehicleOemSet(kTypeNumber);
    return NextResponse.json({
      ok: true,
      kTypeNumber,
      carName,
      mfrName,
      ...(vin ? { vin }        : {}),
      ...(vrm ? { plate: vrm } : {}),
    });

  } catch (err) {
    if (err instanceof VISError) {
      const status = err.statusCode === 404 ? 404 : 502;
      return NextResponse.json({ ok: false, error: err.message }, { status });
    }
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Erreur serveur' },
      { status: 500 },
    );
  }
}
