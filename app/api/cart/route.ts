import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

type Line = { productId: string; qty: number };

function readCart(): Line[] {
  const c = cookies().get('cart')?.value;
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
  return responseWithCart(readCart());
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const productId = String(body?.productId ?? '').trim();
  const qtyNum = parseInt(String(body?.qty ?? '1'), 10);
  const qty = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.min(qtyNum, 99) : 1;
  if (!productId) return NextResponse.json({ ok: false, error: 'productId required' }, { status: 400 });

  const lines = readCart();
  const i = lines.findIndex((l) => l.productId === productId);
  if (i >= 0) lines[i].qty += qty;
  else lines.push({ productId, qty });
  return responseWithCart(lines);
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const productId = String(body?.productId ?? '').trim();
  const qty = parseInt(String(body?.qty ?? ''), 10);
  if (!productId || Number.isNaN(qty)) {
    return NextResponse.json({ ok: false, error: 'productId and qty required' }, { status: 400 });
  }
  const lines = readCart();
  const i = lines.findIndex((l) => l.productId === productId);
  if (i === -1) return NextResponse.json({ ok: false, error: 'not in cart' }, { status: 404 });
  if (qty <= 0) lines.splice(i, 1);
  else lines[i].qty = Math.min(qty, 99);
  return responseWithCart(lines);
}

export async function DELETE(req: Request) {
  let productId = '';
  try {
    const body = await req.json();
    productId = body?.productId ? String(body.productId) : '';
  } catch {}
  if (!productId) return responseWithCart([]); // clear all
  return responseWithCart(readCart().filter((l) => l.productId !== productId));
}