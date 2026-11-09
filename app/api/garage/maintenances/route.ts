import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import logger from '@/lib/logger';

export const runtime = 'nodejs';

export async function GET() {
  const log = logger.child({ handler: 'GET /api/garage/maintenances' });
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id as string | undefined;

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { phone: true },
    });

    const phone = user?.phone?.trim();

    if (!phone) {
      return NextResponse.json({ maintenances: [] }, { status: 200 });
    }

    const [dossiers, categoryRows] = await Promise.all([
      prisma.dossier.findMany({
        where: { phone },
        select: {
          id: true,
          carNumber: true,
          carBrand: true,
          maintenances: {
            orderBy: { performedAt: 'desc' },
            select: {
              id: true,
              performedAt: true,
              mileage: true,
              works: {
                select: {
                  id: true,
                  description: true,
                  images: true,
                  categories: { select: { id: true, name: true, imageUrl: true } },
                },
              },
            },
          },
        },
      }),
      prisma.maintenanceCategory.findMany({
        select: { id: true, name: true, parentId: true, imageUrl: true },
      }),
    ]);

    const categoriesById = new Map(categoryRows.map((row) => [row.id, row]));

    const rootCategory = (id: number) => {
      let current = categoriesById.get(id);
      const seen = new Set<number>();

      while (current?.parentId != null && !seen.has(current.id)) {
        seen.add(current.id);
        const parent = categoriesById.get(current.parentId);
        if (!parent) break;
        current = parent;
      }

      return current ?? null;
    };

    const maintenances = dossiers.flatMap((d) =>
      d.maintenances.map((m) => ({
        id: m.id,
        performedAt: m.performedAt.toISOString(),
        mileage: m.mileage,
        carNumber: d.carNumber,
        carBrand: d.carBrand ?? null,
        works: m.works.map((w) => ({
          id: w.id,
          description: w.description,
          images: w.images,
          categories: w.categories.map((c) => {
            const root = rootCategory(c.id);
            return {
              id: c.id,
              name: c.name,
              imageUrl: c.imageUrl ?? null,
              parent:
                root && root.id !== c.id
                  ? { id: root.id, name: root.name, imageUrl: root.imageUrl ?? null }
                  : null,
            };
          }),
        })),
      }))
    );

    maintenances.sort(
      (a, b) => new Date(b.performedAt).getTime() - new Date(a.performedAt).getTime()
    );

    log.info({ result: { count: maintenances.length } }, 'Garage maintenances fetched');
    return NextResponse.json({ maintenances }, { status: 200 });
  } catch (e: any) {
    log.error({ error: e?.message }, 'Get garage maintenances failed');
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
