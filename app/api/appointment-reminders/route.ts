// POST /api/appointment-reminders — SMS « demain » для підтверджених візитів на завтра (Europe/Paris).
// Захищено LINKED_SET_CACHE_TOKEN. Викликається GitHub Actions щодня о 12:00 за часом Франції.

import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import logger from '@/lib/logger';
import { sendDueAppointmentReminders } from '@/lib/appointment-sms-delivery';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function tokenMatches(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const token = new URL(req.url).searchParams.get('token') ?? req.headers.get('x-cron-token');
  const expected = process.env.LINKED_SET_CACHE_TOKEN;

  if (!expected || !token || !tokenMatches(token, expected)) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }

  try {
    const result = await sendDueAppointmentReminders();
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    logger.error({ err: error }, 'Appointment reminder run failed');
    return NextResponse.json({ ok: false, error: 'Reminder run failed' }, { status: 500 });
  }
}
