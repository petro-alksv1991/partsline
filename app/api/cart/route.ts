import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import logger from '@/lib/logger';

type Line = { productId: string; qty: number };

async function readCart(): Promise<Line[]> {
  const cookieStore = await cookies();
  const c = cookieStore.get('cart')?.value;
  if (!c) return [];
  try {
    const parsed = JSON.parse(c);
    if (Array.isArray(parsed?.lines)) {
      return parsed.lines.filter(
        (l: any) => l && typeof l.productId === 'string' && typeof l.qty === 'number'
      );
    }
    return [];
  } catch {
    return [];
  }
}

function responseWithCart(lines: Line[]) {
  const count = lines.reduce((n, l) => n + (l.qty || 0), 0);
  const res = NextResponse.json({ ok: true, lines, count });
  res.cookies.set('cart', JSON.stringify({ lines }), {
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

export async function GET() {
  const log = logger.child({ handler: 'GET /api/cart' });
  const lines = await readCart();
  log.info({ result: { lineCount: lines.length } }, 'Get cart');
  return responseWithCart(lines);
}

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/cart' });
  const body = await req.json().catch(() => ({}));
  const productId = String(body?.productId ?? '').trim();
  const qtyNum = parseInt(String(body?.qty ?? '1'), 10);
  const qty = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.min(qtyNum, 99) : 1;

  log.info({ params: { productId, qty } }, 'Add to cart');

  if (!productId) {
    log.error({ error: 'productId required' }, 'Cart add failed');
    return NextResponse.json({ ok: false, error: 'productId required' }, { status: 400 });
  }

  const lines = await readCart();
  const i = lines.findIndex((l) => l.productId === productId);
  if (i >= 0) lines[i].qty += qty;
  else lines.push({ productId, qty });

  log.info({ result: { productId, newQty: lines.find(l => l.productId === productId)?.qty } }, 'Cart updated');
  return responseWithCart(lines);
}

export async function PATCH(req: Request) {
  const log = logger.child({ handler: 'PATCH /api/cart' });
  const body = await req.json().catch(() => ({}));
  const productId = String(body?.productId ?? '').trim();
  const qty = parseInt(String(body?.qty ?? ''), 10);

  log.info({ params: { productId, qty } }, 'Update cart item');

  if (!productId || Number.isNaN(qty)) {
    log.error({ error: 'productId and qty required', params: { productId, qty } }, 'Cart update failed');
    return NextResponse.json({ ok: false, error: 'productId and qty required' }, { status: 400 });
  }
  const lines = await readCart();
  const i = lines.findIndex((l) => l.productId === productId);
  if (i === -1) {
    log.error({ error: 'Product not in cart', params: { productId } }, 'Cart update failed');
    return NextResponse.json({ ok: false, error: 'not in cart' }, { status: 404 });
  }
  if (qty <= 0) lines.splice(i, 1);
  else lines[i].qty = Math.min(qty, 99);

  log.info({ result: { productId, qty: qty <= 0 ? 0 : lines[i]?.qty } }, 'Cart item updated');
  return responseWithCart(lines);
}

export async function DELETE(req: Request) {
  const log = logger.child({ handler: 'DELETE /api/cart' });
  let productId = '';
  try {
    const body = await req.json();
    productId = body?.productId ? String(body.productId) : '';
  } catch {}

  log.info({ params: { productId: productId || 'ALL' } }, 'Remove from cart');

  if (!productId) {
    log.info({ result: { cleared: true } }, 'Cart cleared');
    return responseWithCart([]);
  }

  const lines = (await readCart()).filter((l) => l.productId !== productId);
  log.info({ result: { productId, remaining: lines.length } }, 'Cart item removed');
  return responseWithCart(lines);
}
