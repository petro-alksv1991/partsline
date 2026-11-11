import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import logger from '@/lib/logger';
import {
  findUnseenAppointmentNotificationIds,
  markAppointmentNotificationsSeen,
} from '@/lib/appointment-notifications';

export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' };

async function getSessionUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string })?.id ?? null;
}

export async function GET() {
  const log = logger.child({ handler: 'GET /api/account/appointment-notifications' });
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ ok: false }, { status: 401, headers: NO_STORE });
    }

    const ids = await findUnseenAppointmentNotificationIds(userId);
    return NextResponse.json({ ok: true, hasUnseen: ids.length > 0 }, { headers: NO_STORE });
  } catch (e: unknown) {
    const message = (e as Error)?.message || 'Server error';
    log.error({ error: message }, 'Get appointment notifications failed');
    return NextResponse.json({ ok: false, error: message }, { status: 500, headers: NO_STORE });
  }
}

export async function POST() {
  const log = logger.child({ handler: 'POST /api/account/appointment-notifications' });
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ ok: false }, { status: 401, headers: NO_STORE });
    }

    const ids = await findUnseenAppointmentNotificationIds(userId);
    await markAppointmentNotificationsSeen(ids);

    if (ids.length > 0) {
      log.info({ params: { userId }, result: { count: ids.length } }, 'Appointment notifications marked as seen');
    }
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (e: unknown) {
    const message = (e as Error)?.message || 'Server error';
    log.error({ error: message }, 'Mark appointment notifications seen failed');
    return NextResponse.json({ ok: false, error: message }, { status: 500, headers: NO_STORE });
  }
}
