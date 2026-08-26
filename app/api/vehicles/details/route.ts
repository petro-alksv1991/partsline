import { NextResponse, NextRequest } from 'next/server';
import { getVehicleDetails } from '@/lib/tecdoc';
import { getCarsByVehicle } from '@/actions/car.action';
import moment from 'moment';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const ktype = Number(req.nextUrl.searchParams.get('ktype'));
  if (!ktype || isNaN(ktype)) {
    return NextResponse.json({ ok: false, error: 'ktype required' }, { status: 400 });
  }
  try {
    const details = await getVehicleDetails(ktype);
    const engineCode = details?.engineCode?.replace(/\s+/g, '') || '';
    const carsFluidSpecs = await getCarsByVehicle({
      brand: details.mfrName,
      yearFrom: `${moment(details.constructionIntervalFrom).format('YYYY')}`,
      engineCode: engineCode,
    });
    return NextResponse.json({
      ok: true,
      details,
      fluidSpecs: carsFluidSpecs?.fluidSpecs || null,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Erreur TecDoc' },
      { status: 502 },
    );
  }
}
