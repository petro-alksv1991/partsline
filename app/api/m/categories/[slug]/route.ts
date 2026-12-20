import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { fail, ok, errorMessage } from '@/lib/mobile/http';
import { mobileLocale, translationWhere, trDescription, trName } from '@/lib/mobile/i18n';

export const dynamic = 'force-dynamic';

/**
 * Категорія за slug. Підкатегорія повертається разом із батьком (як редірект
 * /category/<child> → /category/<parent>?sub=<child> на сайті).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const translations = translationWhere(mobileLocale(req));
  try {
    const found = await prisma.category.findUnique({ where: { slug }, select: { slug: true, parent: { select: { slug: true } } } });
    if (!found) return fail('Catégorie introuvable', 404);

    const rootSlug = found.parent?.slug ?? found.slug;
    const sub = found.parent ? found.slug : null;

    const [cat, manufacturers] = await Promise.all([
      prisma.category.findUnique({
        where: { slug: rootSlug },
        include: {
          translations,
          children: {
            orderBy: [{ sort: 'asc' }, { name: 'asc' }],
            include: { translations, _count: { select: { products: true, children: true } } },
          },
        },
      }),
      prisma.manufacturer.findMany({ select: { name: true, image: true }, orderBy: { name: 'asc' } }),
    ]);
    if (!cat) return fail('Catégorie introuvable', 404);

    return ok({
      category: {
        id: cat.id,
        name: trName(cat),
        slug: cat.slug,
        image: cat.image ?? null,
        description: trDescription(cat),
        children: cat.children.map((c) => ({
          id: c.id,
          name: trName(c),
          slug: c.slug,
          image: c.image ?? null,
          description: trDescription(c),
          productCount: c._count.products,
        })),
      },
      sub,
      manufacturers,
    });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
