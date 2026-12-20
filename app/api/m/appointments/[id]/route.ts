import type { NextRequest } from 'next/server';
import { schedulesForPhone } from '@/lib/mobile/appointments';
import { getMobileUser } from '@/lib/mobile/auth';
import { mobileLocale } from '@/lib/mobile/i18n';
import { errorMessage, fail, ok, unauthorized } from '@/lib/mobile/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Статус запису (додаток опитує, поки персонал не підтвердить). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail('Rendez-vous introuvable', 404);
  try {
    const [appointment] = await schedulesForPhone(user.phone, { id }, { startDate: 'desc' }, mobileLocale(req));
    if (!appointment) return fail('Rendez-vous introuvable', 404);
    return ok({ appointment });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
