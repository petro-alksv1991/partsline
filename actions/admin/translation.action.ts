'use server';

import { revalidatePath } from 'next/cache';
import type { Locale } from '@prisma/client';
import { PAGE_SIZE } from '@/utils/app-constants';
import { prisma } from '@/lib/prisma';
import { guardAdminMutation, isAdminUnauthorized, requireAdminSession } from '@/lib/auth';
import { HandleError } from '@/utils/common/handle-error.utils';
import { StatusAction } from '@/utils/common/status-action.utils';
import {
  TRANSLATABLE_ENTITIES,
  TRANSLATION_LOCALES,
  translationsSchema,
  type TranslatableEntity,
  type TranslationsFormValues,
} from '@/validators/translation.schema';

type TranslationRow = { locale: Locale; name: string; description?: string | null };

export type TranslationOverviewItem = {
  id: number;
  name: string;
  parentName: string | null;
  translations: Partial<Record<Locale, string>>;
};

export type TranslationsOverview = {
  items: TranslationOverviewItem[];
  total: number;
  totalPages: number;
  pageSize: number;
};

const overviewSelect = {
  id: true,
  name: true,
  parent: { select: { name: true } },
  translations: { select: { locale: true, name: true } },
} as const;

/** Paged list of entity records (subcategories included) with their translated names. */
export async function getTranslationsOverview(
  entity: TranslatableEntity,
  page: number,
  search?: string,
): Promise<TranslationsOverview | ReturnType<typeof StatusAction.unauthorized>> {
  if (!(await requireAdminSession())) return StatusAction.unauthorized();

  const safePage = Math.max(1, Math.floor(page) || 1);
  const q = search?.trim() ?? '';
  const where = q ? { name: { contains: q, mode: 'insensitive' as const } } : {};
  const paging = { take: PAGE_SIZE, skip: (safePage - 1) * PAGE_SIZE };

  type Row = {
    id: number;
    name: string;
    parent?: { name: string } | null;
    translations: { locale: Locale; name: string }[];
  };
  let rows: Row[];
  let total: number;

  switch (entity) {
    case 'category':
      [rows, total] = await Promise.all([
        prisma.category.findMany({
          where,
          select: overviewSelect,
          orderBy: [{ parentId: { sort: 'asc', nulls: 'first' } }, { name: 'asc' }],
          ...paging,
        }),
        prisma.category.count({ where }),
      ]);
      break;
    case 'maintenanceCategory':
      [rows, total] = await Promise.all([
        prisma.maintenanceCategory.findMany({
          where,
          select: overviewSelect,
          orderBy: [{ parentId: { sort: 'asc', nulls: 'first' } }, { name: 'asc' }],
          ...paging,
        }),
        prisma.maintenanceCategory.count({ where }),
      ]);
      break;
    case 'serviceType':
      [rows, total] = await Promise.all([
        prisma.serviceType.findMany({
          where,
          select: { id: true, name: true, translations: overviewSelect.translations },
          orderBy: [{ sort: 'asc' }, { name: 'asc' }],
          ...paging,
        }),
        prisma.serviceType.count({ where }),
      ]);
      break;
    default:
      rows = [];
      total = 0;
  }

  return {
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      parentName: row.parent?.name ?? null,
      translations: Object.fromEntries(row.translations.map((t) => [t.locale, t.name])),
    })),
    total,
    totalPages: Math.ceil(total / PAGE_SIZE),
    pageSize: PAGE_SIZE,
  };
}

function emptyTranslations(): TranslationsFormValues {
  return Object.fromEntries(
    TRANSLATION_LOCALES.map((locale) => [locale, { name: '', description: '' }]),
  ) as TranslationsFormValues;
}

function toFormValues(rows: TranslationRow[]): TranslationsFormValues {
  const values = emptyTranslations();
  for (const row of rows) {
    values[row.locale] = { name: row.name, description: row.description ?? '' };
  }
  return values;
}

async function loadRows(entity: TranslatableEntity, id: number): Promise<TranslationRow[] | null> {
  switch (entity) {
    case 'category': {
      const item = await prisma.category.findUnique({
        where: { id },
        select: { translations: { select: { locale: true, name: true, description: true } } },
      });
      return item?.translations ?? null;
    }
    case 'serviceType': {
      const item = await prisma.serviceType.findUnique({
        where: { id },
        select: { translations: { select: { locale: true, name: true } } },
      });
      return item?.translations ?? null;
    }
    case 'maintenanceCategory': {
      const item = await prisma.maintenanceCategory.findUnique({
        where: { id },
        select: { translations: { select: { locale: true, name: true } } },
      });
      return item?.translations ?? null;
    }
  }
}

export async function getTranslations(entity: TranslatableEntity, id: number) {
  if (!(await requireAdminSession())) return StatusAction.unauthorized();
  if (!TRANSLATABLE_ENTITIES.includes(entity) || !Number.isInteger(id)) {
    return StatusAction.error('Некоректні дані');
  }

  const rows = await loadRows(entity, id);
  if (!rows) return StatusAction.error('Запис не знайдено');
  return StatusAction.success('OK', toFormValues(rows));
}

/**
 * Saves all locales at once: a locale with a non-empty name is upserted,
 * a locale with an empty name is deleted.
 */
export async function saveTranslations(
  entity: TranslatableEntity,
  id: number,
  data: TranslationsFormValues,
) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  if (!TRANSLATABLE_ENTITIES.includes(entity) || !Number.isInteger(id)) {
    return StatusAction.error('Некоректні дані');
  }

  const parsed = translationsSchema.safeParse(data);
  if (!parsed.success) {
    return StatusAction.error(parsed.error.issues[0]?.message ?? 'Некоректні дані');
  }

  const filled = TRANSLATION_LOCALES.filter((locale) => parsed.data[locale].name);
  const empty = TRANSLATION_LOCALES.filter((locale) => !parsed.data[locale].name);

  try {
    const exists = await loadRows(entity, id);
    if (!exists) return StatusAction.error('Запис не знайдено');

    switch (entity) {
      case 'category':
        await prisma.$transaction([
          prisma.categoryTranslation.deleteMany({
            where: { categoryId: id, locale: { in: empty } },
          }),
          ...filled.map((locale) => {
            const { name, description } = parsed.data[locale];
            const fields = { name, description: description || null };
            return prisma.categoryTranslation.upsert({
              where: { categoryId_locale: { categoryId: id, locale } },
              create: { categoryId: id, locale, ...fields },
              update: fields,
            });
          }),
        ]);
        revalidatePath('/admin/translations');
        break;
      case 'serviceType':
        await prisma.$transaction([
          prisma.serviceTypeTranslation.deleteMany({
            where: { serviceTypeId: id, locale: { in: empty } },
          }),
          ...filled.map((locale) => {
            const { name } = parsed.data[locale];
            return prisma.serviceTypeTranslation.upsert({
              where: { serviceTypeId_locale: { serviceTypeId: id, locale } },
              create: { serviceTypeId: id, locale, name },
              update: { name },
            });
          }),
        ]);
        revalidatePath('/admin/translations');
        break;
      case 'maintenanceCategory':
        await prisma.$transaction([
          prisma.maintenanceCategoryTranslation.deleteMany({
            where: { maintenanceCategoryId: id, locale: { in: empty } },
          }),
          ...filled.map((locale) => {
            const { name } = parsed.data[locale];
            return prisma.maintenanceCategoryTranslation.upsert({
              where: {
                maintenanceCategoryId_locale: { maintenanceCategoryId: id, locale },
              },
              create: { maintenanceCategoryId: id, locale, name },
              update: { name },
            });
          }),
        ]);
        revalidatePath('/admin/translations');
        break;
    }

    return StatusAction.success('Переклади збережено');
  } catch (error) {
    return StatusAction.error(HandleError.handlePrismaError(error).message);
  }
}
