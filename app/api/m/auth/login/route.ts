import type { NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { loginSchema } from '@/validators/login.schema';
import { createMobileSession, publicUser } from '@/lib/mobile/auth';
import { errorMessage, fail, ok, readJson } from '@/lib/mobile/http';

export const runtime = 'nodejs';

/** Вхід: та сама перевірка, що в next-auth Credentials (bcrypt + підтверджений e-mail). */
export async function POST(req: NextRequest) {
  const body = await readJson(req);
  const parsed = loginSchema.safeParse(body ?? {});
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Données invalides', 400);

  try {
    const email = parsed.data.email.trim();
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (!user?.passwordHash || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return fail('E-mail ou mot de passe incorrect', 401);
    }
    if (!user.verified) {
      return fail(
        'Veuillez confirmer votre adresse e-mail avant de vous connecter. Consultez votre boîte de réception.',
        403,
        { code: 'EmailNotVerified' },
      );
    }
    const session = await createMobileSession(user.id);
    return ok({ token: session.token, expiresAt: session.expiresAt.toISOString(), user: publicUser(user) });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
