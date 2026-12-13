import type { NextRequest } from 'next/server';
import { schedulesForPhone } from '@/lib/mobile/appointments';
import { getMobileUser } from '@/lib/mobile/auth';
import { errorMessage, fail, ok, unauthorized } from '@/lib/mobile/http';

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
