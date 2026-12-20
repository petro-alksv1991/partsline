import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getMobileUser } from '@/lib/mobile/auth';
import { mobileLocale, translationWhere, trName } from '@/lib/mobile/i18n';
import { errorMessage, fail, ok, unauthorized } from '@/lib/mobile/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Історія обслуговування (Mon garage): як /api/garage/maintenances, за телефоном користувача. */
export async function GET(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  const phone = user.phone?.trim();
  if (!phone) return ok({ maintenances: [] });
  const translations = { ...translationWhere(mobileLocale(req)), select: { name: true } };

  try {
    const [dossiers, categoryRows] = await Promise.all([
      prisma.dossier.findMany({
        where: { phone },
        select: {
          carNumber: true,
          carBrand: true,
          images: true,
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
                  categories: { select: { id: true } },
                },
              },
            },
          },
        },
      }),
      prisma.maintenanceCategory.findMany({
        select: { id: true, name: true, parentId: true, imageUrl: true, translations },
      }),
    ]);

    const byId = new Map(categoryRows.map((row) => [row.id, row]));
    const rootOf = (id: number) => {
      let current = byId.get(id);
      const seen = new Set<number>();
      while (current?.parentId != null && !seen.has(current.id)) {
        seen.add(current.id);
        const parent = byId.get(current.parentId);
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
        carImages: d.images,
        works: m.works.map((w) => ({
          id: w.id,
          description: w.description,
          images: w.images,
          categories: w.categories.flatMap(({ id }) => {
            const c = byId.get(id);
            if (!c) return [];
            const root = rootOf(id);
            return [
              {
                id,
                name: trName(c),
                imageUrl: c.imageUrl ?? null,
                parent: root && root.id !== id ? { id: root.id, name: trName(root), imageUrl: root.imageUrl ?? null } : null,
              },
            ];
          }),
        })),
      })),
    );
    maintenances.sort((a, b) => b.performedAt.localeCompare(a.performedAt));
    return ok({ maintenances });
  } catch (e) {
    return fail(errorMessage(e, 'Erreur serveur'), 500);
  }
}
