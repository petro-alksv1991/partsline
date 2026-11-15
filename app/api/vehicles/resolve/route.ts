import { NextRequest, NextResponse } from 'next/server';
import { resolvePlate, resolveVin, VISError } from '@/lib/vis';
import { prisma } from '@/lib/prisma';
import { readVehicleOemSet } from '@/lib/matching/vehicle-oem-cache';
import { consumeVehicleSearchQuota } from '@/lib/vehicle-search-quota';

export const runtime = 'nodejs';

const CACHE_TTL_DAYS = 30;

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

    // Кеш DB лише для плак (квота VIS обмежена 100 кліками)
    if (type === 'plate') {
      const normalizedPlate = q.replace(/[\s\-]/g, '').toUpperCase();

      const cached = await prisma.vehicleLookupCache.findUnique({
        where: { plate: normalizedPlate },
      });

      if (cached) {
        const ageDays = (Date.now() - cached.createdAt.getTime()) / (1000 * 60 * 60 * 24);
        if (ageDays < CACHE_TTL_DAYS) {
          // Cache HIT = зекономлений кредит VIS → +1 консультація (неблокуюче, для /visquota)
          prisma.vehicleLookupCache.update({
            where: { plate: normalizedPlate }, data: { lookups: { increment: 1 } },
          }).catch(() => {});
          void readVehicleOemSet(cached.kTypeNumber);
          return NextResponse.json({
            ok:          true,
            kTypeNumber: cached.kTypeNumber,
            carName:     cached.carName,
            mfrName:     cached.mfrName,
            ...(cached.vin ? { vin: cached.vin } : {}),
          });
        }
      }

      const vehicles = await resolvePlate(normalizedPlate);
      if (vehicles.length === 0) {
        return NextResponse.json({ ok: false, error: 'Véhicule introuvable' }, { status: 404 });
      }

      const { kTypeNumber, carName, mfrName, vin, vrm } = vehicles[0];

      // Écriture non-bloquante. create → lookups=1 (1er vrai appel VIS) ; update (résolution après
      // expiration TTL = nouvel appel VIS) → +1 consultation.
      prisma.vehicleLookupCache.upsert({
        where:  { plate: normalizedPlate },
        update: { kTypeNumber, carName, mfrName, vin: vin ?? null, createdAt: new Date(), lookups: { increment: 1 } },
        create: { plate: normalizedPlate, kTypeNumber, carName, mfrName, vin: vin ?? null },
      }).catch(err => console.error('[VIS cache write error]', err));

      void readVehicleOemSet(kTypeNumber);
      return NextResponse.json({
        ok: true,
        kTypeNumber,
        carName,
        mfrName,
        ...(vin ? { vin }        : {}),
        ...(vrm ? { plate: vrm } : {}),
      });
    }

    // VIN — без кешу (квота необмежена)
    const vehicles = await resolveVin(q);
    if (vehicles.length === 0) {
      return NextResponse.json({ ok: false, error: 'Véhicule introuvable' }, { status: 404 });
    }

    const { kTypeNumber, carName, mfrName, vin, vrm } = vehicles[0];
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
