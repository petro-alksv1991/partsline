import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { fail, ok, errorMessage } from '@/lib/mobile/http';
import { mobileLocale, translationWhere, trDescription, trName } from '@/lib/mobile/i18n';

export const dynamic = 'force-dynamic';

/** Усі кореневі категорії з підкатегоріями (бічне меню / каталог), мовою додатку. */
export async function GET(req: NextRequest) {
  const translations = translationWhere(mobileLocale(req));
  try {
    const roots = await prisma.category.findMany({
      where: { parentId: null },
      include: {
        translations,
        children: { orderBy: [{ sort: 'asc' }, { name: 'asc' }], include: { translations } },
      },
      orderBy: [{ sort: 'asc' }, { name: 'asc' }],
    });
    return ok({
      categories: roots.map((c) => ({
        id: c.id,
        name: trName(c),
        slug: c.slug,
        image: c.image ?? null,
        description: trDescription(c),
        children: c.children.map((s) => ({
          id: s.id,
          name: trName(s),
          slug: s.slug,
          image: s.image ?? null,
          description: trDescription(s),
        })),
      })),
    });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
