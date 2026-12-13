import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { fail, ok, errorMessage } from '@/lib/mobile/http';

export const dynamic = 'force-dynamic';

/**
 * Категорія за slug. Підкатегорія повертається разом із батьком (як редірект
 * /category/<child> → /category/<parent>?sub=<child> на сайті).
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  try {
    const found = await prisma.category.findUnique({ where: { slug }, select: { slug: true, parent: { select: { slug: true } } } });
    if (!found) return fail('Catégorie introuvable', 404);

    const rootSlug = found.parent?.slug ?? found.slug;
    const sub = found.parent ? found.slug : null;

    const [cat, manufacturers] = await Promise.all([
      prisma.category.findUnique({
        where: { slug: rootSlug },
        include: {
          children: {
            orderBy: [{ sort: 'asc' }, { name: 'asc' }],
            include: { _count: { select: { products: true, children: true } } },
          },
        },
      }),
      prisma.manufacturer.findMany({ select: { name: true, image: true }, orderBy: { name: 'asc' } }),
    ]);
    if (!cat) return fail('Catégorie introuvable', 404);

    return ok({
      category: {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        image: cat.image ?? null,
        description: cat.description ?? null,
        children: cat.children.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          image: c.image ?? null,
          description: c.description ?? null,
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
