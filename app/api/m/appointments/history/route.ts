import type { NextRequest } from 'next/server';
import { schedulesForPhone } from '../../_lib/appointments';
import { getMobileUser } from '../../_lib/auth';
import { errorMessage, fail, ok, unauthorized } from '../../_lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Усі записи користувача (як getAppointmentHistory). */
export async function GET(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  try {
    return ok({ appointments: await schedulesForPhone(user.phone, {}, { startDate: 'desc' }) });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
