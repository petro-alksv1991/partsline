'use server';

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { guardAdminMutation, isAdminUnauthorized } from '@/lib/auth';
import { manufacturerImageKey } from '@/lib/manufacturer-image';
import logger from '@/lib/logger';
import { deleteFromS3 } from '@/lib/s3';
import { PAGE_SIZE } from '@/utils/app-constants';
import { HandleError } from '@/utils/common/handle-error.utils';
import { StatusAction } from '@/utils/common/status-action.utils';
import {
  manufacturerSchema,
  type ManufacturerFormValues,
} from '@/validators/manufacturer.schema';

export type ManufacturerListItem = {
  id: number;
  name: string;
  image: string | null;
};

export type ManufacturersPageData = {
  items: ManufacturerListItem[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: number;
  error?: string;
};

export async function getManufacturersPage(
  page: number,
  search?: string,
): Promise<ManufacturersPageData> {
  const log = logger.child({ action: 'getManufacturersPage' });
  const safePage = Math.max(1, Math.floor(page) || 1);
  const q = search?.trim() ?? '';
  log.info({ params: { page: safePage, search: q } }, 'Fetch manufacturers');

  const where: Prisma.ManufacturerWhereInput = q
    ? { name: { contains: q, mode: 'insensitive' } }
    : {};

  try {
    const [items, total] = await Promise.all([
      prisma.manufacturer.findMany({
        where,
        select: { id: true, name: true, image: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take: PAGE_SIZE,
        skip: (safePage - 1) * PAGE_SIZE,
      }),
      prisma.manufacturer.count({ where }),
    ]);

    log.info({ result: { total, page: safePage } }, 'Manufacturers fetched');

    return {
      items,
      total,
      page: safePage,
      totalPages: Math.ceil(total / PAGE_SIZE),
      pageSize: PAGE_SIZE,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Server error';
    log.error({ error: message, params: { page: safePage, search: q } }, 'Fetch manufacturers failed');
    return {
      items: [],
      total: 0,
      page: safePage,
      totalPages: 0,
      pageSize: PAGE_SIZE,
      error: 'Не вдалося завантажити виробників',
    };
  }
}

export async function createManufacturer(data: ManufacturerFormValues) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'createManufacturer' });
  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'createManufacturer');
    return auth;
  }

  const parsed = manufacturerSchema.safeParse(data);
  if (!parsed.success) {
    const error = parsed.error.issues[0]?.message ?? 'Некоректні дані';
    log.error({ error, params: { data } }, 'Validation failed');
    return StatusAction.error(error);
  }

  const image = parsed.data.image?.trim() || null;
  if (image && !manufacturerImageKey(image)) {
    return StatusAction.error('Некоректне зображення');
  }

  log.info({ params: { name: parsed.data.name, image } }, 'Create manufacturer');

  try {
    await prisma.manufacturer.create({
      data: {
        name: parsed.data.name,
        image,
      },
    });
    log.info({ result: { name: parsed.data.name } }, 'Manufacturer created');
    return StatusAction.success('Виробника створено');
  } catch (error) {
    const handled = HandleError.handlePrismaError(error);
    const message =
      handled.code === 'P2002' ? 'Виробник з такою назвою вже існує' : handled.message;
    log.error({ error: message, params: { name: parsed.data.name } }, 'Create manufacturer failed');
    return StatusAction.error(message);
  }
}

async function deleteManufacturerImage(url: string | null) {
  const key = manufacturerImageKey(url);
  if (!key) return;
  try {
    await deleteFromS3(key);
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : error, params: { key } },
      'Failed to delete manufacturer image',
    );
  }
}

export async function updateManufacturer(id: number, data: ManufacturerFormValues) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'updateManufacturer' });
  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'updateManufacturer');
    return auth;
  }

  const parsed = manufacturerSchema.safeParse(data);
  if (!parsed.success) {
    const error = parsed.error.issues[0]?.message ?? 'Некоректні дані';
    log.error({ error, params: { id, data } }, 'Validation failed');
    return StatusAction.error(error);
  }

  const image = parsed.data.image?.trim() || null;

  try {
    const existing = await prisma.manufacturer.findUnique({
      where: { id },
      select: { id: true, image: true },
    });
    if (!existing) return StatusAction.error('Виробника не знайдено');

    if (image && image !== existing.image && !manufacturerImageKey(image)) {
      return StatusAction.error('Некоректне зображення');
    }

    log.info({ params: { id, name: parsed.data.name, image } }, 'Update manufacturer');

    await prisma.manufacturer.update({
      where: { id },
      data: {
        name: parsed.data.name,
        image,
      },
    });

    if (existing.image && existing.image !== image) {
      await deleteManufacturerImage(existing.image);
    }

    log.info({ result: { id } }, 'Manufacturer updated');
    return StatusAction.success('Виробника оновлено');
  } catch (error) {
    const handled = HandleError.handlePrismaError(error);
    const message =
      handled.code === 'P2002' ? 'Виробник з такою назвою вже існує' : handled.message;
    log.error({ error: message, params: { id, name: parsed.data.name } }, 'Update manufacturer failed');
    return StatusAction.error(message);
  }
}

export async function deleteManufacturer(id: number) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'deleteManufacturer' });
  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'deleteManufacturer');
    return auth;
  }

  log.info({ params: { id } }, 'Delete manufacturer');

  try {
    const existing = await prisma.manufacturer.findUnique({
      where: { id },
      select: { image: true },
    });
    if (!existing) return StatusAction.error('Виробника не знайдено');

    await prisma.manufacturer.delete({ where: { id } });
    await deleteManufacturerImage(existing.image);

    log.info({ result: { id } }, 'Manufacturer deleted');
    return StatusAction.success('Виробника видалено');
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message;
    log.error({ error: message, params: { id } }, 'Delete manufacturer failed');
    return StatusAction.error(message);
  }
}
