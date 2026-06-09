import { NextResponse } from 'next/server';
import { getMakes } from '@/lib/tecdoc';

export const runtime = 'nodejs';

// Пагінація повністю прихована в getMakes() — повертає всі марки за один виклик
export async function GET() {
  try {
    const makes = await getMakes();
    return NextResponse.json({ ok: true, makes });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Erreur TecDoc' },
      { status: 502 },
    );
  }
}
