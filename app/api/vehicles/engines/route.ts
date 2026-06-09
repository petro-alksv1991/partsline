import { NextResponse, NextRequest } from 'next/server';
import { getEngines } from '@/lib/tecdoc';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const mfrId          = Number(req.nextUrl.searchParams.get('mfrId'));
  const modelSeriesId  = Number(req.nextUrl.searchParams.get('modelSeriesId'));
  // Обидва параметри обов'язкові — getEngines фільтрує за маркою І серією моделі одночасно
  if (!mfrId || !modelSeriesId) {
    return NextResponse.json({ ok: false, error: 'mfrId and modelSeriesId required' }, { status: 400 });
  }
  try {
    const engines = await getEngines(mfrId, modelSeriesId);
    return NextResponse.json({ ok: true, engines });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Erreur TecDoc' },
      { status: 502 },
    );
  }
}
