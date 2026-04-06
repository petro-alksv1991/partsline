import { NextResponse } from 'next/server';
import logger from '@/lib/logger';

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/admin/login' });
  const { user, pass } = await req.json();
  log.info({ params: { user } }, 'Admin login attempt');
  if (user === process.env.ADMIN_USER && pass === process.env.ADMIN_PASS) {
    const res = NextResponse.json({ ok: true });
    const opts = { httpOnly: true, sameSite: 'lax' as const, path: '/', maxAge: 60 * 60 * 24 * 30 };
    res.cookies.set('admin', '1', opts);
    res.cookies.set('admin_auth', '1', opts);
    res.cookies.set('is_admin', '1', opts);
    log.info({ result: { ok: true, user } }, 'Admin login success');
    return res;
  }
  log.error({ error: 'Invalid credentials', params: { user } }, 'Admin login failed');
  return NextResponse.json({ ok: false }, { status: 401 });
}
