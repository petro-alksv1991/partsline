import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from './../../../lib/auth';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import logger from '@/lib/logger';

async function saveProfile(formData: FormData) {
  'use server';
  const session = await getServerSession(authOptions);
  if (!(session?.user as any)?.id) {
    logger.warn('saveProfile: unauthenticated access attempt');
    redirect('/login?returnTo=/account/vehicles');
  }
  const userId: string = session.user.id;

  const email = (formData.get('customer_email') as string | null)?.trim() || '';
  const phone = (formData.get('customer_phone') as string | null)?.trim() || '';
  const firstName = (formData.get('customer_first_name') as string | null)?.trim() || '';
  const lastName = (formData.get('customet_last_name') as string | null)?.trim() || '';
  const companyName = (formData.get('companyName') as string | null)?.trim() || '';
  const vatNumber = (formData.get('vatNumber') as string | null)?.trim() || '';

  logger.info({ userId, email, phone, firstName, lastName, companyName, vatNumber }, 'saveProfile: updating user');

  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        email: email || undefined,
        phone: phone || null,
        firstName: firstName || null,
        lastName: lastName || null,
        companyName: companyName || null,
        vatNumber: vatNumber || null,
        updatedAt: new Date(),
      },
    });
    logger.info({ userId }, 'saveProfile: user updated successfully');
  } catch (err) {
    logger.error({ userId, err }, 'saveProfile: failed to update user');
    throw err;
  }

  revalidatePath('/account/vehicles');
  redirect('/account/vehicles?ok=1');
}

export default async function ProfilePage(props: { searchParams?: Promise<{ ok?: string }> }) {
  const searchParams = await props.searchParams;
  const session = await getServerSession(authOptions);
  if (!(session?.user as any)?.id) redirect('/login?returnTo=/account/vehicles');
  const userId: string = session.user.id;

  const user = await prisma.user.findUnique({ where: { id: userId } });

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 max-w-lg">
      <h2 className="text-xl font-semibold text-gray-900 mb-5">Mes informations</h2>

      {searchParams?.ok && (
        <div className="mb-4 px-4 py-2.5 rounded-lg bg-green-50 border border-green-200 text-green-700 text-sm">
          Données enregistrées avec succès.
        </div>
      )}
      <form action={saveProfile} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <input
            name="customer_email"
            type="email"
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            defaultValue={user?.email || ''}
            placeholder="Email"
            required
            autoComplete="off"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Téléphone</label>
          <input
            name="customer_phone"
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            defaultValue={user?.phone || ''}
            placeholder="+380 XX XXX XX XX"
            autoComplete="off"
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Prénom</label>
            <input
              name="customer_first_name"
              className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              defaultValue={user?.firstName || ''}
              autoComplete="new-password"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nom de famille</label>
            <input
              name="customet_last_name"
              className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              defaultValue={user?.lastName || ''}
              autoComplete="off"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nom de la compagnie</label>
          <input
            name="companyName"
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            defaultValue={user?.companyName || ''}
            placeholder="AUTO CLUB FR"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">N° TVA intracommunautaire</label>
          <input
            name="vatNumber"
            className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            defaultValue={user?.vatNumber || ''}
            placeholder="FR75928902188"
          />
        </div>

        <button type="submit" className="btn btn-primary min-w-[8rem] justify-center">Enregistrer</button>
      </form>
    </div>
  );
}