import type { NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getMobileUser } from '@/lib/mobile/auth';
import { fail, ok, readJson, unauthorized } from '@/lib/mobile/http';

export const runtime = 'nodejs';

const schema = z
  .object({
    password: z.string().min(1, 'Mot de passe requis'),
    confirmPassword: z.string().min(1, 'Confirmation du mot de passe requis'),
  })
  .refine((d) => d.password === d.confirmPassword, { message: 'Les mots de passe ne correspondent pas' });

export async function PUT(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  const parsed = schema.safeParse((await readJson(req)) ?? {});
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Données invalides');
  try {
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    return ok({ message: 'Mot de passe mis à jour avec succès' });
  } catch {
    return fail('Impossible de mettre à jour le mot de passe', 500);
  }
}
