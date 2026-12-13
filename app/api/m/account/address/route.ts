import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getMobileUser } from '@/lib/mobile/auth';
import { errorMessage, fail, ok, readJson, unauthorized } from '@/lib/mobile/http';

export const runtime = 'nodejs';

// Як addressSchema у app/account/address/AddressForm.tsx. На сайті в користувача одна адреса.
const addressSchema = z.object({
  country: z.string().trim().min(1, 'Le pays est requis'),
  street: z.string().trim().min(1, 'La rue est requise'),
  house: z.string().trim().min(1, 'Le numéro de maison est requis').regex(/^\d+$/, 'Le numéro de la maison doit être composé de chiffres'),
  zip: z.string().trim().min(1, 'Le code postal est requis'),
  city: z.string().trim().min(1, 'La ville est requise'),
});

export async function PUT(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  const parsed = addressSchema.safeParse((await readJson(req)) ?? {});
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Données invalides');
  const d = parsed.data;
  try {
    const data = { country: d.country, street: d.street, house: Number(d.house) || 0, zip: d.zip, city: d.city, isDefault: true };
    const existing = await prisma.address.findFirst({ where: { userId: user.id }, orderBy: { isDefault: 'desc' } });
    if (existing) await prisma.address.update({ where: { id: existing.id }, data });
    else await prisma.address.create({ data: { ...data, userId: user.id } });
    return ok({ address: { ...d }, message: 'Adresse enregistrée avec succès.' });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
