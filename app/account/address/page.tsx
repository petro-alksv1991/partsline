// app/account/address/page.tsx
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from './../../../lib/auth';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import logger from '@/lib/logger';

async function saveAddress(formData: FormData) {
  'use server';
  const session = await getServerSession(authOptions);
  if (!(session?.user as any)?.id) {
    logger.warn('saveAddress: unauthenticated access attempt');
    redirect('/login');
  }
  const userId: string = session.user.id;

  const country = (formData.get('country') as string | null)?.trim() || '';
  const street = (formData.get('street') as string | null)?.trim() || '';
  const house = (formData.get('house') as unknown as number | null) || null;
  const zip = (formData.get('zip') as string | null)?.trim() || '';
  const city = (formData.get('city') as string | null)?.trim() || '';

  logger.info({ userId, country, street, house, zip, city }, 'saveAddress: saving address');

  const existing = await prisma.address.findFirst({
    where: { userId },
    orderBy: { isDefault: 'desc' },
  });

  try {
    if (existing) {
      const houseToNumber = Number(house) || Number(existing.house);
      await prisma.address.update({
        where: { id: existing.id },
        data: {
          country: country || existing.country,
          house: houseToNumber || null,
          street: street || existing.street,
          zip: zip || existing.zip,
          city: city || existing.city,
          isDefault: true,
          updatedAt: new Date(),
        },
      });
      logger.info({ userId, addressId: existing.id }, 'saveAddress: address updated');
    } else {
      const created = await prisma.address.create({
        data: {
          userId,
          country,
          house: Number(house) || null,
          street,
          zip,
          city,
          isDefault: true,
          updatedAt: new Date(),
        },
      });
      logger.info({ userId, addressId: created.id }, 'saveAddress: address created');
    }
  } catch (err) {
    logger.error({ userId, err }, 'saveAddress: failed to save address');
    throw err;
  }

  revalidatePath('/account/address');
  redirect('/account/address?ok=1');
}

export default async function AddressPage(props: { searchParams?: Promise<{ ok?: string }> }) {
  const searchParams = await props.searchParams;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/login');
  const userId: string = session.user.id;

  const addr = await prisma.address.findFirst({
    where: { userId },
    orderBy: { isDefault: 'desc' },
  });

  return (
    <div className="max-w-lg mx-auto p-6">
      <h1 className="text-2xl font-bold mb-4">Adresse</h1>
      <a href="/account" className="btn btn-neutral mb-4">← Retour</a>
      {searchParams?.ok && (
        <div className="mb-3 text-green-600">Adresse enregistrée.</div>
      )}

      <form action={saveAddress} className="space-y-4">
        <div>
          <label className="block text-sm mb-1">Pays</label>
          <input
            name="country"
            className="w-full border rounded px-3 py-2"
            defaultValue={addr?.country}
            placeholder="France"
            required
          />
        </div>

        <div>
          <label className="block text-sm mb-1">Rue</label>
          <input
            name="street"
            className="w-full border rounded px-3 py-2"
            defaultValue={addr?.street}
            placeholder="Rue Gay-Lussac"
            required
          />
        </div>

        <div>
          <label className="block text-sm mb-1">Numéro de maison</label>
          <input
            type='number'
            name="house"
            className="w-full border rounded px-3 py-2"
            defaultValue={addr?.house}
            placeholder="17"
            required
          />
        </div>

        <div>
          <label className="block text-sm mb-1">Code postal</label>
          <input
            name="zip"
            className="w-full border rounded px-3 py-2"
            defaultValue={addr?.zip}
            placeholder="95500"
            required
          />
        </div>

        <div>
          <label className="block text-sm mb-1">Ville</label>
          <input
            name="city"
            className="w-full border rounded px-3 py-2"
            defaultValue={addr?.city}
            placeholder="Gonesse"
            required
          />
        </div>

        <button type="submit" className="btn btn-primary justify-center min-w-[8rem]">Enregistrer</button>
      </form>
    </div>
  );
}