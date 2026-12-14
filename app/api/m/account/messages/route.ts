import type { NextRequest } from 'next/server';
import { listClientMessages, markClientMessagesRead } from '@/lib/client-messages';
import { getMobileUser } from '@/lib/mobile/auth';
import { errorMessage, fail, ok, unauthorized } from '@/lib/mobile/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Розділ «Messages»: підтвердження, відмови й нагадування про записи (текст як у SMS). */
export async function GET(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  try {
    return ok(await listClientMessages(user.phone));
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}

/** Позначити всі повідомлення прочитаними. */
export async function POST(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  try {
    await markClientMessagesRead(user.phone);
    return ok({ unread: 0 });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
