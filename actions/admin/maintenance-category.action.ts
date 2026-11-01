'use server';

import { prisma } from '@/lib/prisma';
import { guardAdminMutation, isAdminUnauthorized } from '@/lib/auth';
import { maintenanceCategoryImageKey } from '@/lib/maintenance-category-image';
import { HandleError } from '@/utils/common/handle-error.utils';
import { StatusAction } from '@/utils/common/status-action.utils';
import {
  maintenanceCategorySchema,
  type MaintenanceCategoryFormValues,
} from '@/validators/maintenance-category.schema';

export type MaintenanceCategoryOption = {
  id: number;
  name: string;
  children: MaintenanceCategoryOption[];
};

export async function getMaintenanceCategories(): Promise<MaintenanceCategoryOption[]> {
  const rows = await prisma.maintenanceCategory.findMany({
    select: { id: true, name: true, parentId: true },
    orderBy: { name: 'asc' },
  });

  const byParent = new Map<number | null, typeof rows>();
  for (const row of rows) {
    const list = byParent.get(row.parentId) ?? [];
    list.push(row);
    byParent.set(row.parentId, list);
  }

  const toTree = (parentId: number | null): MaintenanceCategoryOption[] =>
    (byParent.get(parentId) ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      children: toTree(row.id),
    }));

  return toTree(null);
}

export async function createMaintenanceCategory(data: MaintenanceCategoryFormValues) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const parsed = maintenanceCategorySchema.safeParse(data);
  if (!parsed.success) {
    return StatusAction.error(parsed.error.issues[0]?.message ?? 'Некоректні дані');
  }

  try {
    if (parsed.data.parentId != null) {
      const parent = await prisma.maintenanceCategory.findUnique({
        where: { id: parsed.data.parentId },
        select: { id: true },
      });
      if (!parent) return StatusAction.error('Батьківську категорію не знайдено');
    }

    const imageUrl = parsed.data.imageUrl?.trim() || null;
    if (imageUrl && !maintenanceCategoryImageKey(imageUrl)) {
      return StatusAction.error('Некоректне зображення');
    }

    await prisma.maintenanceCategory.create({
      data: {
        name: parsed.data.name,
        imageUrl,
        ...(parsed.data.parentId != null
          ? { parent: { connect: { id: parsed.data.parentId } } }
          : {}),
      },
    });

    return StatusAction.success('Категорію створено');
  } catch (error) {
    return StatusAction.error(HandleError.handlePrismaError(error).message);
  }
}
