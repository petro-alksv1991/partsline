import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  const { user, pass } = await req.json();
  if (user === process.env.ADMIN_USER && pass === process.env.ADMIN_PASS) {
    const res = NextResponse.json({ ok: true });
    // ставимо кілька cookie, щоб 100% збігалось з middleware
    const opts = { httpOnly: true, sameSite: 'lax' as const, path: '/', maxAge: 60 * 60 * 24 * 30 };
    res.cookies.set('admin', '1', opts);
    res.cookies.set('admin_auth', '1', opts);
    res.cookies.set('is_admin', '1', opts);
    return res;
  }
  return NextResponse.json({ ok: false }, { status: 401 });
}