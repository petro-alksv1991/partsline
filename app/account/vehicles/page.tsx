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

  const email = (formData.get('email') as string | null)?.trim() || '';
  const phone = (formData.get('phone') as string | null)?.trim() || '';
  const firstName = (formData.get('firstName') as string | null)?.trim() || '';
  const lastName = (formData.get('lastName') as string | null)?.trim() || '';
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
    <div className="max-w-lg mx-auto p-6">
      <h1 className="text-2xl font-bold mb-2">Mes informations</h1>
      <a href="/account" className="btn btn-neutral mb-4">← Retour</a>

      {searchParams?.ok && (
        <div className="mb-3 text-green-600">Données enregistrées.</div>
      )}
      <form action={saveProfile} className="space-y-4">
        <div>
          <label className="block text-sm mb-1">Adresse e-mail</label>
          <input
            name="email"
            type="email"
            className="w-full border rounded px-3 py-2"
            defaultValue={user?.email || ''}
            placeholder="autoclubservise@gmail.com"
            required
          />
        </div>
        <div>
          <label className="block text-sm mb-1">Numéro de téléphone</label>
          <input
            name="phone"
            className="w-full border rounded px-3 py-2"
            defaultValue={user?.phone || ''}
            placeholder="0666049553"
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm mb-1">Prénom</label>
            <input
              name="firstName"
              className="w-full border rounded px-3 py-2"
              defaultValue={user?.firstName || ''}
              placeholder="Andrii"
            />
          </div>
          <div>
            <label className="block text-sm mb-1">Nom de famille</label>
            <input
              name="lastName"
              className="w-full border rounded px-3 py-2"
              defaultValue={user?.lastName || ''}
              placeholder="Karpiuk"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm mb-1">Nom de la compagnie</label>
          <input
            name="companyName"
            className="w-full border rounded px-3 py-2"
            defaultValue={user?.companyName || ''}
            placeholder="AUTO CLUB FR"
          />
        </div>
        <div>
          <label className="block text-sm mb-1">N° TVA intracommunautaire</label>
          <input
            name="vatNumber"
            className="w-full border rounded px-3 py-2"
            defaultValue={user?.vatNumber || ''}
            placeholder="FR75928902188"
          />
        </div>

        <button type="submit" className="btn btn-primary">Enregistrer</button>
      </form>
    </div>
  );
}