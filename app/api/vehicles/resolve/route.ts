import { NextRequest, NextResponse } from 'next/server';
import { resolvePlate, VISError } from '@/lib/vis';
import { resolveVin } from '@/lib/vis';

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

    const vehicles = type === 'plate' ? await resolvePlate(q) : await resolveVin(q);

    if (vehicles.length === 0) {
      return NextResponse.json({ ok: false, error: 'Véhicule introuvable' }, { status: 404 });
    }

    const { kTypeNumber, carName, mfrName, vin, vrm } = vehicles[0];
    return NextResponse.json({
      ok: true,
      kTypeNumber,
      carName,
      mfrName,
      ...(vin  ? { vin }        : {}),
      ...(vrm  ? { plate: vrm } : {}),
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
