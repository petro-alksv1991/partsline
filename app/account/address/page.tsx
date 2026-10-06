import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from './../../../lib/auth';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import logger from '@/lib/logger';
import { AddressForm, type AddressFormValues, type AddressActionResult } from './AddressForm';
import { ProfileSection } from '@/components/account/profile-section';

async function saveAddress(data: AddressFormValues): Promise<AddressActionResult> {
  'use server';

  const session = await getServerSession(authOptions);
  if (!(session?.user as any)?.id) {
    logger.warn('saveAddress: unauthenticated access attempt');
    redirect('/login');
  }
  const userId: string = session.user.id;

  logger.info({ userId, city: data.livr_ville }, 'saveAddress: saving address');

  const existing = await prisma.address.findFirst({
    where: { userId },
    orderBy: { isDefault: 'desc' },
  });

  try {
    const houseNumber = Number(data.house) || null;

    if (existing) {
      await prisma.address.update({
        where: { id: existing.id },
        data: {
          country: data.livr_pays,
          street: data.street,
          house: houseNumber,
          zip: data.livr_cp,
          city: data.livr_ville,
          isDefault: true,
          updatedAt: new Date(),
        },
      });
      logger.info({ userId, addressId: existing.id }, 'saveAddress: address updated');
    } else {
      const created = await prisma.address.create({
        data: {
          userId,
          country: data.livr_pays,
          street: data.street,
          house: houseNumber,
          zip: data.livr_cp,
          city: data.livr_ville,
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
  return { success: true };
}

export default async function AddressPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/login');
  const userId: string = session.user.id;

  const addr = await prisma.address.findFirst({
    where: { userId },
    orderBy: { isDefault: 'desc' },
  });

  return (
    <ProfileSection>
      <AddressForm
        action={saveAddress}
        address={{
          country: addr?.country,
          street: addr?.street,
          house: addr?.house,
          zip: addr?.zip,
          city: addr?.city,
        }}
      />
    </ProfileSection>
  );
}
