// app/admin/contacts/page.tsx
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import { guardAdminMutation, isAdminUnauthorized } from '@/lib/auth';
import logger from '@/lib/logger';


export default async function ContactsPage() {
  const data  = await prisma.contactInfo.findFirst();

  async function saveAction(formData: FormData) {
    'use server';

    const auth = await guardAdminMutation();
    if (isAdminUnauthorized(auth)) {
      redirect('/admin/login');
    }

    const payload = {
      title: String(formData.get('title') ?? ''),
      subtitle: String(formData.get('subtitle') ?? ''),
      phone: String(formData.get('customer_phone') ?? ''),
      email: String(formData.get('email') ?? ''),
    };

    logger.info({ ...payload }, 'saveAction [contacts]: saving contact info');

    const data = await prisma.contactInfo.findFirst();

    try {
      if (!data) {
        await prisma.contactInfo.create({ data: payload });
        logger.info({ ...payload }, 'saveAction [contacts]: contact info created');
      } else {
        await prisma.contactInfo.update({ where: { id: data.id }, data: payload });
        logger.info({ id: data.id, ...payload }, 'saveAction [contacts]: contact info updated');
      }
    } catch (err) {
      logger.error({ err, ...payload }, 'saveAction [contacts]: failed to save contact info');
      throw err;
    }

    redirect('/admin');
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-semibold mb-4">Контакти (головна сторінка)</h1>

      <form action={saveAction} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Заголовок</label>
          <input
            name="title"
            defaultValue={data?.title || ''}
            className="w-full rounded-md border px-3 py-2"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Підзаголовок</label>
          <input
            name="subtitle"
            defaultValue={data?.subtitle || ''}
            className="w-full rounded-md border px-3 py-2"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Контакти</label>
            <input
              id="customer_phone"
              name="customer_phone"
              defaultValue={data?.phone || ''}
              className="w-full rounded-md border px-3 py-2"
              autoComplete="off"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              type="email"
              name="email"
              defaultValue={data?.email || ''}
              className="w-full rounded-md border px-3 py-2"
            />
          </div>
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            className="rounded-md bg-black px-4 py-2 text-white hover:bg-black/90"
          >
            Зберегти
          </button>
        </div>
      </form>
    </div>
  );
}