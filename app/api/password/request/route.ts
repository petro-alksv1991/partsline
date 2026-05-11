import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import crypto from 'node:crypto';
import logger from '@/lib/logger';

export const runtime = 'nodejs';

function b64url(buf: Buffer | string) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/,'');
}
function signToken(payload: object, secret: string) {
  const body = JSON.stringify(payload);
  const enc = b64url(body);
  const sig = b64url(crypto.createHmac('sha256', secret).update(enc).digest());
  return `${enc}.${sig}`;
}

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/password/request' });
  try {
    const { email } = await req.json();
    log.info({ params: { email } }, 'Password reset request');

    if (!email) {
      log.error({ error: 'Missing email' }, 'Validation failed');
      return NextResponse.json({ error: 'Adresse électronique requise' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { email } });

    const exp = Math.floor(Date.now() / 1000) + 60 * 60;
    const secret = process.env.NEXTAUTH_SECRET || 'dev_secret_change_me_please';
    const token = user ? signToken({ email, exp }, secret) : null;

    const base = process.env.NEXTAUTH_URL || 'http://localhost:3000';
    const resetUrl = token ? `${base}/reset-password?token=${token}` : null;

    log.info({ result: { ok: true, userFound: !!user } }, 'Password reset token generated');
    return NextResponse.json({ ok: true, resetUrl }, { status: 200 });
  } catch (e: any) {
    log.error({ error: e?.message }, 'Password reset request failed');
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
