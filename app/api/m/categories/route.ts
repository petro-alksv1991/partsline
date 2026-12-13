import { prisma } from '@/lib/prisma';
import { fail, ok, errorMessage } from '@/lib/mobile/http';

export const dynamic = 'force-dynamic';

/** Усі кореневі категорії з підкатегоріями (бічне меню / каталог). */
export async function GET() {
  try {
    const roots = await prisma.category.findMany({
      where: { parentId: null },
      include: { children: { orderBy: [{ sort: 'asc' }, { name: 'asc' }] } },
      orderBy: [{ sort: 'asc' }, { name: 'asc' }],
    });
    return ok({
      categories: roots.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        image: c.image ?? null,
        description: c.description ?? null,
        children: c.children.map((s) => ({
          id: s.id,
          name: s.name,
          slug: s.slug,
          image: s.image ?? null,
          description: s.description ?? null,
        })),
      })),
    });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
