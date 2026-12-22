import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getMobileUser, publicUser } from '@/lib/mobile/auth';
import { errorMessage, fail, ok, readJson, unauthorized } from '@/lib/mobile/http';
import { deleteUserAccount, verifyUserPassword } from '@/lib/account-deletion';

export const runtime = 'nodejs';

// Як profileSchema у app/account/vehicles/VehiclesForm.tsx.
const profileSchema = z.object({
  email: z.string().trim().min(1, "L'email est requis").email('Email invalide'),
  phone: z.string().trim().min(1, 'Le numéro de contact est requis').regex(/^\+33[0-9]{9}$/, 'Format invalide (ex: +33xxxxxxxxx)'),
  firstName: z.string().trim().optional(),
  lastName: z.string().trim().optional(),
  companyName: z.string().trim().optional(),
  vatNumber: z.string().trim().optional(),
});

async function loadAddress(userId: string) {
  const address = await prisma.address.findFirst({ where: { userId }, orderBy: { isDefault: 'desc' } });
  return address
    ? { country: address.country, city: address.city, street: address.street, house: String(address.house || ''), zip: address.zip }
    : null;
}

export async function GET(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  return ok({ user: publicUser(user), address: await loadAddress(user.id) });
}

export async function PUT(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  const parsed = profileSchema.safeParse((await readJson(req)) ?? {});
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Données invalides');
  const d = parsed.data;
  try {
    if (d.email.toLowerCase() !== user.email.toLowerCase()) {
      const taken = await prisma.user.findFirst({
        where: { email: { equals: d.email, mode: 'insensitive' }, id: { not: user.id } },
        select: { id: true },
      });
      if (taken) return fail("L'adresse électronique est déjà utilisée.", 409);
    }
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        email: d.email,
        phone: d.phone || null,
        firstName: d.firstName || null,
        lastName: d.lastName || null,
        companyName: d.companyName || null,
        vatNumber: d.vatNumber || null,
      },
    });
    return ok({ user: publicUser(updated), message: 'Données enregistrées avec succès.' });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}

// Видалення акаунта з додатку (вимога Google Play). Пароль підтверджує, що це власник.
export async function DELETE(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  const body = (await readJson<{ password?: unknown }>(req)) ?? {};
  const password = typeof body.password === 'string' ? body.password : '';
  if (!password) return fail('Le mot de passe est requis.');
  if (!(await verifyUserPassword(user.id, password))) return fail('Mot de passe incorrect.', 403);
  try {
    await deleteUserAccount(user.id);
    return ok({ message: 'Votre compte a été supprimé.' });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
