import type { NextRequest } from 'next/server';
import { schedulesForPhone } from '../../_lib/appointments';
import { getMobileUser } from '../../_lib/auth';
import { errorMessage, fail, ok, unauthorized } from '../../_lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Статус запису (додаток опитує, поки персонал не підтвердить). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail('Rendez-vous introuvable', 404);
  try {
    const [appointment] = await schedulesForPhone(user.phone, { id }, { startDate: 'desc' });
    if (!appointment) return fail('Rendez-vous introuvable', 404);
    return ok({ appointment });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
