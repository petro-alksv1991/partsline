import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcrypt';
import crypto from 'crypto';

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
  if (payload.exp < Math.floor(Date.now() / 1000)) return null; // прострочено
  return { email: payload.email as string };
}

export async function POST(req: Request) {
  try {
    const { token, password } = await req.json();
    if (!token || !password) {
      return NextResponse.json({ error: 'Données incorrectes' }, { status: 400 });
    }
    const secret = process.env.NEXTAUTH_SECRET || 'dev_secret_change_me_please';
    const parsed = validToken(token, secret);
    if (!parsed) {
      return NextResponse.json({ error: 'Lien invalide ou expiré' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { email: parsed.email } });
    if (!user) {
      // Не палимо користувача
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.update({ where: { email: parsed.email }, data: { passwordHash } });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e) {
    console.error('PASSWORD_RESET_ERROR', e);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}