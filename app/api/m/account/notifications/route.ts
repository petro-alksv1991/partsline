import type { NextRequest } from 'next/server';
import {
  findUnseenAppointmentNotificationIds,
  markAppointmentNotificationsSeen,
} from '@/lib/appointment-notifications';
import { getMobileUser } from '@/lib/mobile/auth';
import { errorMessage, fail, ok, unauthorized } from '@/lib/mobile/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Крапка «нові відповіді щодо записів» біля іконки акаунта. */
export async function GET(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  try {
    const ids = await findUnseenAppointmentNotificationIds(user.id);
    return ok({ hasUnseen: ids.length > 0 });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}

export async function POST(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  try {
    const ids = await findUnseenAppointmentNotificationIds(user.id);
    await markAppointmentNotificationsSeen(ids);
    return ok({ hasUnseen: false });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
