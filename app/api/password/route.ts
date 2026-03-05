import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import crypto from 'crypto';

export const runtime = 'nodejs';

// HMAC-підпис: payload.base64url + '.' + sig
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
  try {
    const { email } = await req.json();
    if (!email) return NextResponse.json({ error: 'Adresse électronique requise' }, { status: 400 });

    // Перевіримо існування (але не палимо користувача стороннім)
    const user = await prisma.user.findUnique({ where: { email } });

    // Токен діє 1 годину
    const exp = Math.floor(Date.now() / 1000) + 60 * 60;
    const secret = process.env.NEXTAUTH_SECRET || 'dev_secret_change_me_please';

    // Якщо користувач існує — генеруємо токен; якщо ні — віддаємо «успіх» без лінка
    const token = user ? signToken({ email, exp }, secret) : null;

    const base = process.env.NEXTAUTH_URL || 'http://localhost:3000';
    const resetUrl = token ? `${base}/reset-password?token=${token}` : null;

    // У проді ти б вислав email; у dev повертаємо лінк напряму
    return NextResponse.json({ ok: true, resetUrl }, { status: 200 });
  } catch (e) {
    console.error('PASSWORD_REQUEST_ERROR', e);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}