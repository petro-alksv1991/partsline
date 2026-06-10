import { NextResponse, NextRequest } from 'next/server';
import { getVehicleDetails } from '@/lib/tecdoc';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const ktype = Number(req.nextUrl.searchParams.get('ktype'));
  if (!ktype || isNaN(ktype)) {
    return NextResponse.json({ ok: false, error: 'ktype required' }, { status: 400 });
  }
  try {
    const details = await getVehicleDetails(ktype);
    return NextResponse.json({ ok: true, details });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Erreur TecDoc' },
      { status: 502 },
    );
  }
}
