'use server';

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { PAGE_SIZE } from '@/utils/app-constants';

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
