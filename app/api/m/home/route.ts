import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { fail, ok, errorMessage } from '@/lib/mobile/http';
import { mobileLocale, translationWhere, trDescription, trName } from '@/lib/mobile/i18n';

export const dynamic = 'force-dynamic';

/** Головна: категорії з прапорцем showOnHome (як app/page.tsx) і контакти. */
export async function GET(req: NextRequest) {
  const translations = translationWhere(mobileLocale(req));
  try {
    const [roots, contact] = await Promise.all([
      prisma.category.findMany({
        where: { showOnHome: true, parentId: null },
        include: {
          translations,
          children: { orderBy: [{ sort: 'asc' }, { name: 'asc' }], include: { translations } },
        },
        orderBy: [{ sort: 'asc' }, { name: 'asc' }],
      }),
      prisma.contactInfo.findFirst(),
    ]);
    return ok({
      categories: roots.map((c) => ({
        id: c.id,
        name: trName(c),
        slug: c.slug,
        image: c.image ?? null,
        description: trDescription(c),
        children: c.children.map((s) => ({ id: s.id, name: trName(s), slug: s.slug, image: s.image ?? null })),
      })),
      contact: contact
        ? { title: contact.title, subtitle: contact.subtitle, phone: contact.phone, email: contact.email }
        : null,
    });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
