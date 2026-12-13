import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { isExpoPushToken } from '@/lib/expo-push';
import { getMobileUser } from '@/lib/mobile/auth';
import { errorMessage, fail, ok, readJson, unauthorized } from '@/lib/mobile/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PLATFORMS = new Set(['ios', 'android']);

/** Прив'язати Expo push-токен пристрою до поточного користувача. */
export async function POST(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  const body = await readJson<{ token?: unknown; platform?: unknown }>(req);
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  const platform = typeof body?.platform === 'string' && PLATFORMS.has(body.platform) ? body.platform : null;
  if (!isExpoPushToken(token) || !platform) return fail('Jeton de notification invalide.');
  try {
    // Той самий пристрій після входу в інший акаунт переходить до нового користувача.
    await prisma.pushToken.upsert({
      where: { token },
      create: { token, platform, userId: user.id },
      update: { platform, userId: user.id },
    });
    return ok({});
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}

/** Відв'язати пристрій (вихід з акаунта). */
export async function DELETE(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  const body = await readJson<{ token?: unknown }>(req);
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (!token) return fail('Jeton de notification invalide.');
  try {
    await prisma.pushToken.deleteMany({ where: { token, userId: user.id } });
    return ok({});
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
