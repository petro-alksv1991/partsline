import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import logger from '@/lib/logger';

export const runtime = 'nodejs';

function b64urlDecode(str: string) {
  const pad = 4 - (str.length % 4 || 4);
  const fixed = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad);
  return Buffer.from(fixed, 'base64').toString('utf8');
}
function validToken(token: string, secret: string): { email: string } | null {
  const [enc, sig] = token.split('.');
  if (!enc || !sig) return null;
  const expected = crypto.createHmac('sha256', secret).update(enc).digest('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/,'');
  if (expected !== sig) return null;
  const json = b64urlDecode(enc);
  let payload: any;
  try { payload = JSON.parse(json); } catch { return null; }
  if (!payload?.email || !payload?.exp) return null;
  if (payload.exp < Math.floor(Date.now() / 1000)) return null;
  return { email: payload.email as string };
}

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/password/reset' });
  try {
    const { token, password } = await req.json();
    log.info({}, 'Password reset');

    if (!token || !password) {
      log.error({ error: 'Missing token or password' }, 'Validation failed');
      return NextResponse.json({ error: 'Données incorrectes' }, { status: 400 });
    }
    const secret = process.env.NEXTAUTH_SECRET || 'dev_secret_change_me_please';
    const parsed = validToken(token, secret);
    if (!parsed) {
      log.error({ error: 'Invalid or expired token' }, 'Token validation failed');
      return NextResponse.json({ error: 'Lien invalide ou expiré' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { email: parsed.email } });
    if (!user) {
      log.info({ result: { ok: true, userFound: false } }, 'Password reset skipped (user not found)');
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.update({ where: { email: parsed.email }, data: { passwordHash } });

    log.info({ result: { ok: true, email: parsed.email } }, 'Password reset success');
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e: any) {
    log.error({ error: e?.message }, 'Password reset failed');
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
