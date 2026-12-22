// app/api/account/delete/route.ts — видалення акаунта з сайту (сторінка /suppression-compte).
// Працює без сесії: користувач підтверджує email і пароль, тож сторінкою можна скористатися
// і без встановленого додатку (вимога Google Play до посилання на видалення акаунта).
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { deleteUserAccount, verifyUserPassword } from '@/lib/account-deletion';

export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' };

const schema = z.object({
  email: z.string().trim().min(1).email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/account/delete' });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Email et mot de passe requis.' }, { status: 400, headers: NO_STORE });
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: parsed.data.email, mode: 'insensitive' } },
    select: { id: true },
  });
  if (!user || !(await verifyUserPassword(user.id, parsed.data.password))) {
    return NextResponse.json({ ok: false, error: 'Email ou mot de passe incorrect.' }, { status: 401, headers: NO_STORE });
  }

  try {
    await deleteUserAccount(user.id);
    log.info({ result: { userId: user.id } }, 'Account deleted');
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    log.error({ error, userId: user.id }, 'Account deletion failed');
    return NextResponse.json({ ok: false, error: 'Erreur serveur. Veuillez réessayer.' }, { status: 500, headers: NO_STORE });
  }
}
