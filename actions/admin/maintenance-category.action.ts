'use server';

import { prisma } from '@/lib/prisma';
import { guardAdminMutation, isAdminUnauthorized } from '@/lib/auth';
import { maintenanceCategoryImageKey } from '@/lib/maintenance-category-image';
import { deleteFromS3 } from '@/lib/s3';
import logger from '@/lib/logger';
import { PAGE_SIZE } from '@/utils/app-constants';
import { HandleError } from '@/utils/common/handle-error.utils';
import { StatusAction } from '@/utils/common/status-action.utils';
import {
  maintenanceCategorySchema,
  type MaintenanceCategoryFormValues,
} from '@/validators/maintenance-category.schema';

export type MaintenanceCategoryOption = {
  id: number;
  name: string;
  parentId: number | null;
  imageUrl: string | null;
  children: MaintenanceCategoryOption[];
};

export async function getMaintenanceCategories(): Promise<MaintenanceCategoryOption[]> {
  const rows = await prisma.maintenanceCategory.findMany({
    select: { id: true, name: true, parentId: true, imageUrl: true },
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
      parentId: row.parentId,
      imageUrl: row.imageUrl,
      children: toTree(row.id),
    }));

  return toTree(null);
}

export type MaintenanceCategoriesPage = {
  roots: MaintenanceCategoryOption[];
  total: number;
  pageSize: number;
};

export async function getMaintenanceCategoriesPage(
  page: number,
): Promise<MaintenanceCategoriesPage> {
  const safePage = Math.max(1, Math.floor(page) || 1);
  const select = { id: true, name: true, parentId: true, imageUrl: true } as const;

  const [rootRows, total] = await Promise.all([
    prisma.maintenanceCategory.findMany({
      where: { parentId: null },
      select,
      orderBy: { name: 'asc' },
      take: PAGE_SIZE,
      skip: (safePage - 1) * PAGE_SIZE,
    }),
    prisma.maintenanceCategory.count({ where: { parentId: null } }),
  ]);

  const byParent = new Map<number, typeof rootRows>();
  let levelIds = rootRows.map((row) => row.id);
  while (levelIds.length > 0) {
    const rows = await prisma.maintenanceCategory.findMany({
      where: { parentId: { in: levelIds } },
      select,
      orderBy: { name: 'asc' },
    });
    for (const row of rows) {
      const list = byParent.get(row.parentId!) ?? [];
      list.push(row);
      byParent.set(row.parentId!, list);
    }
    levelIds = rows.map((row) => row.id);
  }

  const toNode = (row: (typeof rootRows)[number]): MaintenanceCategoryOption => ({
    ...row,
    children: (byParent.get(row.id) ?? []).map(toNode),
  });

  return { roots: rootRows.map(toNode), total, pageSize: PAGE_SIZE };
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

async function deleteCategoryImage(url: string | null) {
  const key = maintenanceCategoryImageKey(url);
  if (!key) return;
  try {
    await deleteFromS3(key);
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : error, params: { key } },
      'Failed to delete maintenance category image',
    );
  }
}

async function isDescendantOrSelf(categoryId: number, candidateId: number): Promise<boolean> {
  let currentId: number | null = candidateId;
  const visited = new Set<number>();
  while (currentId != null && !visited.has(currentId)) {
    if (currentId === categoryId) return true;
    visited.add(currentId);
    const row: { parentId: number | null } | null =
      await prisma.maintenanceCategory.findUnique({
        where: { id: currentId },
        select: { parentId: true },
      });
    currentId = row?.parentId ?? null;
  }
  return false;
}

export async function updateMaintenanceCategory(
  id: number,
  data: MaintenanceCategoryFormValues,
) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const parsed = maintenanceCategorySchema.safeParse(data);
  if (!parsed.success) {
    return StatusAction.error(parsed.error.issues[0]?.message ?? 'Некоректні дані');
  }

  try {
    const existing = await prisma.maintenanceCategory.findUnique({
      where: { id },
      select: { id: true, imageUrl: true },
    });
    if (!existing) return StatusAction.error('Категорію не знайдено');

    const parentId = parsed.data.parentId;
    if (parentId != null) {
      const parent = await prisma.maintenanceCategory.findUnique({
        where: { id: parentId },
        select: { id: true },
      });
      if (!parent) return StatusAction.error('Батьківську категорію не знайдено');
      if (await isDescendantOrSelf(id, parentId)) {
        return StatusAction.error(
          'Категорію не можна вкласти в саму себе або в її дочірню категорію',
        );
      }
    }

    const imageUrl = parsed.data.imageUrl?.trim() || null;
    if (imageUrl && imageUrl !== existing.imageUrl && !maintenanceCategoryImageKey(imageUrl)) {
      return StatusAction.error('Некоректне зображення');
    }

    await prisma.maintenanceCategory.update({
      where: { id },
      data: {
        name: parsed.data.name,
        imageUrl,
        parent: parentId != null ? { connect: { id: parentId } } : { disconnect: true },
      },
    });

    if (existing.imageUrl && existing.imageUrl !== imageUrl) {
      await deleteCategoryImage(existing.imageUrl);
    }

    return StatusAction.success('Категорію оновлено');
  } catch (error) {
    return StatusAction.error(HandleError.handlePrismaError(error).message);
  }
}

export async function deleteMaintenanceCategory(id: number) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  try {
    const existing = await prisma.maintenanceCategory.findUnique({
      where: { id },
      select: { imageUrl: true, _count: { select: { children: true } } },
    });
    if (!existing) return StatusAction.error('Категорію не знайдено');
    if (existing._count.children > 0) {
      return StatusAction.error('Спочатку видаліть або перенесіть дочірні категорії');
    }

    await prisma.maintenanceCategory.delete({ where: { id } });
    await deleteCategoryImage(existing.imageUrl);

    return StatusAction.success('Категорію видалено');
  } catch (error) {
    return StatusAction.error(HandleError.handlePrismaError(error).message);
  }
}
