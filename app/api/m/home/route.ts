import { prisma } from '@/lib/prisma';
import { fail, ok, errorMessage } from '@/lib/mobile/http';

export const dynamic = 'force-dynamic';

/** Головна: категорії з прапорцем showOnHome (як app/page.tsx) і контакти. */
export async function GET() {
  try {
    const [roots, contact] = await Promise.all([
      prisma.category.findMany({
        where: { showOnHome: true, parentId: null },
        include: { children: { orderBy: [{ sort: 'asc' }, { name: 'asc' }] } },
        orderBy: [{ sort: 'asc' }, { name: 'asc' }],
      }),
      prisma.contactInfo.findFirst(),
    ]);
    return ok({
      categories: roots.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        image: c.image ?? null,
        description: c.description ?? null,
        children: c.children.map((s) => ({ id: s.id, name: s.name, slug: s.slug, image: s.image ?? null })),
      })),
      contact: contact
        ? { title: contact.title, subtitle: contact.subtitle, phone: contact.phone, email: contact.email }
        : null,
    });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
