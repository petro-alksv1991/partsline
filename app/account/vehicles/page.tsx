import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from './../../../lib/auth';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import logger from '@/lib/logger';
import { VehiclesForm, type ProfileFormValues, type ProfileActionResult } from './VehiclesForm';
import { ProfileSection } from '@/components/account/profile-section';

async function saveProfile(data: ProfileFormValues): Promise<ProfileActionResult> {
  'use server';

  const session = await getServerSession(authOptions);
  if (!(session?.user as any)?.id) {
    logger.warn('saveProfile: unauthenticated access attempt');
    redirect('/login?returnTo=/account/vehicles');
  }
  const userId: string = session.user.id;

  logger.info({ userId, email: data.customer_email }, 'saveProfile: updating user');

  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        email: data.customer_email || undefined,
        phone: data.customer_phone || null,
        firstName: data.customer_first_name || null,
        lastName: data.customer_last_name || null,
        companyName: data.companyName || null,
        vatNumber: data.vatNumber || null,
        updatedAt: new Date(),
      },
    });
    logger.info({ userId }, 'saveProfile: user updated successfully');
  } catch (err) {
    logger.error({ userId, err }, 'saveProfile: failed to update user');
    throw err;
  }

  revalidatePath('/account/vehicles');
  return { success: true };
}

export default async function ProfilePage() {
  const session = await getServerSession(authOptions);
  if (!(session?.user as any)?.id) redirect('/login?returnTo=/account/vehicles');
  const userId: string = session.user.id;

  const user = await prisma.user.findUnique({ where: { id: userId } });

  return (
    <ProfileSection>
      <VehiclesForm
        action={saveProfile}
        user={{
          email: user?.email,
          phone: user?.phone,
          firstName: user?.firstName,
          lastName: user?.lastName,
          companyName: user?.companyName,
          vatNumber: user?.vatNumber,
        }}
      />
    </ProfileSection>
  );
}
