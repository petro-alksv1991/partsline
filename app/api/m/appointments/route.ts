import type { NextRequest } from 'next/server';
import { createGuestAppointment } from '@/actions/appointment.action';
import { schedulesForPhone } from '@/lib/mobile/appointments';
import { getMobileUser } from '@/lib/mobile/auth';
import { mobileLocale } from '@/lib/mobile/i18n';
import { errorMessage, fail, ok, readJson, unauthorized } from '@/lib/mobile/http';
import { BLOCKING_SCHEDULE_STATUS } from '@/lib/schedule-slot';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Майбутні записи користувача (як getUpcomingAppointments). */
export async function GET(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  try {
    const upcoming = await schedulesForPhone(
      user.phone,
      { ...BLOCKING_SCHEDULE_STATUS, endDate: { gte: new Date() } },
      { startDate: 'asc' },
      mobileLocale(req),
    );
    return ok({ appointments: upcoming, prefill: { name: user.firstName ?? '', phone: user.phone ?? '' } });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}

/**
 * Новий запис (гість або користувач). Створюється той самий Schedule (source CLIENT,
 * status null — чекає підтвердження), що й з форм сайту: та сама валідація та перевірка
 * зайнятості слоту.
 */
export async function POST(req: NextRequest) {
  const body = (await readJson<Record<string, unknown>>(req)) ?? {};
  try {
    const result = await createGuestAppointment({
      appointmentName: String(body.appointmentName ?? '').trim(),
      phone: String(body.phone ?? '').trim(),
      carNumber: String(body.carNumber ?? '').trim(),
      description: String(body.description ?? ''),
      serviceTypeIds: Array.isArray(body.serviceTypeIds) ? body.serviceTypeIds.map(Number) : [],
      startDate: String(body.startDate ?? ''),
    });
    if (result.status !== 'SUCCESS') return fail(result.message, 400);
    const schedule = (result as { data?: { id: number } }).data;
    return ok({ id: schedule?.id ?? null, message: result.message }, { status: 201 });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
