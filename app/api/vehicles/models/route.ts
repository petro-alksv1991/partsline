import { NextResponse, NextRequest } from 'next/server';
import { getModelSeries } from '@/lib/tecdoc';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const mfrId = Number(req.nextUrl.searchParams.get('mfrId'));
  if (!mfrId) {
    return NextResponse.json({ ok: false, error: 'mfrId required' }, { status: 400 });
  }
  try {
    const models = await getModelSeries(mfrId);
    return NextResponse.json({ ok: true, models });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Erreur TecDoc' },
      { status: 502 },
    );
  }
}
