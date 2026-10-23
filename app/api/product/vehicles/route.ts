import { NextResponse } from 'next/server';
import { z } from 'zod';
import { readCompatibleBrands } from '@/lib/product-vehicles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const brandsQuery = z.object({
  sku: z.string().trim().max(80).optional().default(''),
  code: z.string().trim().max(80).optional().default(''),
  brand: z.string().trim().min(1).max(80),
});

function isAbort(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const parsed = brandsQuery.safeParse({
    sku: params.get('sku') ?? '',
    code: params.get('code') ?? '',
    brand: params.get('brand') ?? '',
  });
  if (!parsed.success || (!parsed.data.sku && !parsed.data.code)) {
    return NextResponse.json({ ok: false, error: 'Paramètres invalides' }, { status: 400 });
  }

  try {
    const brands = await readCompatibleBrands(
      {
        sku: parsed.data.sku,
        code: parsed.data.code,
        brand: parsed.data.brand,
      },
      request.signal,
    );
    return NextResponse.json(
      { ok: true, brands },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    if (isAbort(err) || request.signal.aborted) {
      return new NextResponse(null, { status: 499 });
    }
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Erreur TecDoc' },
      { status: 502 },
    );
  }
}
