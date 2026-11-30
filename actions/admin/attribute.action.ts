'use server';

import type { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { guardAdminMutation, isAdminUnauthorized } from '@/lib/auth';
import { toAttributeSlug } from '@/lib/attribute-slug';
import logger from '@/lib/logger';
import { PAGE_SIZE } from '@/utils/app-constants';
import { HandleError } from '@/utils/common/handle-error.utils';
import { Status, StatusAction } from '@/utils/common/status-action.utils';
import {
  attributeFormSchema,
  type AttributeFormValues,
} from '@/validators/attribute.schema';
import type { ProductAttributeOption } from '@/types/product-attribute';

export type AttributeListItem = {
  id: number;
  name: string;
  slug: string;
  termCount: number;
  productCount: number;
  termPreview: string[];
};

export type AttributesPageData = {
  items: AttributeListItem[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: number;
  error?: string;
};

export type AttributeTermItem = {
  id: number;
  name: string;
  slug: string;
};

export type AttributeDetail = {
  id: number;
  name: string;
  slug: string;
  productCount: number;
  terms: AttributeTermItem[];
};

function revalidateAttributes(id?: number) {
  revalidatePath('/admin/attributes');
  if (id) revalidatePath(`/admin/attributes/${id}`);
}

function resolveSlug(name: string, slugInput?: string) {
  const explicit = Boolean(slugInput?.trim());
  const slug = toAttributeSlug(explicit ? slugInput!.trim() : name);
  if (!slug) return { error: 'Назва має містити літери або цифри' as const };
  return { slug, explicit };
}

async function nextFreeSlug(base: string, isTaken: (slug: string) => Promise<boolean>) {
  if (!(await isTaken(base))) return base;
  for (let n = 2; n < 100; n += 1) {
    const candidate = `${base}-${n}`;
    if (!(await isTaken(candidate))) return candidate;
  }
  return null;
}

export async function getProductAttributeCatalog(): Promise<{
  items: ProductAttributeOption[];
  error?: string;
}> {
  const log = logger.child({ action: 'getProductAttributeCatalog' });
  try {
    const items = await prisma.productAttribute.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        terms: {
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          select: { id: true, name: true, slug: true },
        },
      },
    });
    return { items };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Server error';
    log.error({ error: message }, 'Fetch attribute catalog failed');
    return { items: [], error: 'Не вдалося завантажити фільтри' };
  }
}

export async function getAttributesPage(page: number, search?: string): Promise<AttributesPageData> {
  const log = logger.child({ action: 'getAttributesPage' });
  const safePage = Math.max(1, Math.floor(page) || 1);
  const q = search?.trim() ?? '';

  const where: Prisma.ProductAttributeWhereInput = q
    ? {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { slug: { contains: q, mode: 'insensitive' } },
        ],
      }
    : {};

  try {
    const [rows, total] = await Promise.all([
      prisma.productAttribute.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take: PAGE_SIZE,
        skip: (safePage - 1) * PAGE_SIZE,
        select: {
          id: true,
          name: true,
          slug: true,
          _count: { select: { terms: true, assignments: true } },
          terms: {
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
            take: 6,
            select: { name: true },
          },
        },
      }),
      prisma.productAttribute.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        termCount: row._count.terms,
        productCount: row._count.assignments,
        termPreview: row.terms.map((term) => term.name),
      })),
      total,
      page: safePage,
      totalPages: Math.ceil(total / PAGE_SIZE),
      pageSize: PAGE_SIZE,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Server error';
    log.error({ error: message, params: { page: safePage, search: q } }, 'Fetch attributes failed');
    return {
      items: [],
      total: 0,
      page: safePage,
      totalPages: 0,
      pageSize: PAGE_SIZE,
      error: 'Не вдалося завантажити фільтри',
    };
  }
}

export async function getAttributeDetail(id: number): Promise<AttributeDetail | null> {
  const attribute = await prisma.productAttribute.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      slug: true,
      _count: { select: { assignments: true } },
      terms: {
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, slug: true },
      },
    },
  });

  if (!attribute) return null;

  return {
    id: attribute.id,
    name: attribute.name,
    slug: attribute.slug,
    productCount: attribute._count.assignments,
    terms: attribute.terms,
  };
}

export async function createAttribute(data: AttributeFormValues) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'createAttribute' });
  if (isAdminUnauthorized(auth)) return auth;

  const parsed = attributeFormSchema.safeParse(data);
  if (!parsed.success) {
    return StatusAction.error(parsed.error.issues[0]?.message ?? 'Некоректні дані');
  }

  const resolved = resolveSlug(parsed.data.name, parsed.data.slug);
  if ('error' in resolved) return StatusAction.error(resolved.error);

  const nameTaken = await prisma.productAttribute.findFirst({
    where: { name: { equals: parsed.data.name, mode: 'insensitive' } },
    select: { id: true },
  });
  if (nameTaken) return StatusAction.error('Фільтр з такою назвою вже існує');

  const slug = resolved.explicit
    ? resolved.slug
    : await nextFreeSlug(resolved.slug, async (candidate) => {
        const found = await prisma.productAttribute.findUnique({
          where: { slug: candidate },
          select: { id: true },
        });
        return Boolean(found);
      });

  if (!slug) return StatusAction.error('Не вдалося створити slug');
  if (resolved.explicit) {
    const slugTaken = await prisma.productAttribute.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (slugTaken) return StatusAction.error('Такий slug вже використовується');
  }

  try {
    await prisma.productAttribute.create({
      data: { name: parsed.data.name, slug },
    });
    revalidateAttributes();
    log.info({ result: { name: parsed.data.name, slug } }, 'Attribute created');
    return StatusAction.success('Фільтр створено');
  } catch (error) {
    const handled = HandleError.handlePrismaError(error);
    const message = handled.code === 'P2002' ? 'Фільтр з такою назвою вже існує' : handled.message;
    log.error({ error: message, params: { name: parsed.data.name } }, 'Create attribute failed');
    return StatusAction.error(message);
  }
}

export async function updateAttribute(id: number, data: AttributeFormValues) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'updateAttribute' });
  if (isAdminUnauthorized(auth)) return auth;

  const parsed = attributeFormSchema.safeParse(data);
  if (!parsed.success) {
    return StatusAction.error(parsed.error.issues[0]?.message ?? 'Некоректні дані');
  }

  const resolved = resolveSlug(parsed.data.name, parsed.data.slug);
  if ('error' in resolved) return StatusAction.error(resolved.error);

  const nameTaken = await prisma.productAttribute.findFirst({
    where: {
      id: { not: id },
      name: { equals: parsed.data.name, mode: 'insensitive' },
    },
    select: { id: true },
  });
  if (nameTaken) return StatusAction.error('Фільтр з такою назвою вже існує');

  const slug = resolved.explicit
    ? resolved.slug
    : await nextFreeSlug(resolved.slug, async (candidate) => {
        const found = await prisma.productAttribute.findFirst({
          where: { slug: candidate, id: { not: id } },
          select: { id: true },
        });
        return Boolean(found);
      });

  if (!slug) return StatusAction.error('Не вдалося створити slug');
  if (resolved.explicit) {
    const slugTaken = await prisma.productAttribute.findFirst({
      where: { slug, id: { not: id } },
      select: { id: true },
    });
    if (slugTaken) return StatusAction.error('Такий slug вже використовується');
  }

  try {
    await prisma.productAttribute.update({
      where: { id },
      data: { name: parsed.data.name, slug },
    });
    revalidateAttributes(id);
    log.info({ result: { id, slug } }, 'Attribute updated');
    return StatusAction.success('Фільтр оновлено');
  } catch (error) {
    const handled = HandleError.handlePrismaError(error);
    const message =
      handled.code === 'P2025'
        ? 'Фільтр не знайдено'
        : handled.code === 'P2002'
          ? 'Фільтр з такою назвою вже існує'
          : handled.message;
    log.error({ error: message, params: { id } }, 'Update attribute failed');
    return StatusAction.error(message);
  }
}

export async function deleteAttribute(id: number) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'deleteAttribute' });
  if (isAdminUnauthorized(auth)) return auth;

  try {
    await prisma.productAttribute.delete({ where: { id } });
    revalidateAttributes(id);
    log.info({ result: { id } }, 'Attribute deleted');
    return StatusAction.success('Фільтр видалено');
  } catch (error) {
    const handled = HandleError.handlePrismaError(error);
    const message = handled.code === 'P2025' ? 'Фільтр не знайдено' : handled.message;
    log.error({ error: message, params: { id } }, 'Delete attribute failed');
    return StatusAction.error(message);
  }
}

type AttributeTermResult = {
  status: Status;
  message: string;
  data?: AttributeTermItem;
};

export async function createAttributeTerm(
  attributeId: number,
  data: AttributeFormValues,
): Promise<AttributeTermResult> {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'createAttributeTerm' });
  if (isAdminUnauthorized(auth)) return auth;

  const parsed = attributeFormSchema.safeParse(data);
  if (!parsed.success) {
    return StatusAction.error(parsed.error.issues[0]?.message ?? 'Некоректні дані');
  }

  const attribute = await prisma.productAttribute.findUnique({
    where: { id: attributeId },
    select: { id: true },
  });
  if (!attribute) return StatusAction.error('Фільтр не знайдено');

  const resolved = resolveSlug(parsed.data.name, parsed.data.slug);
  if ('error' in resolved) return StatusAction.error(resolved.error);

  const nameTaken = await prisma.productAttributeTerm.findFirst({
    where: {
      attributeId,
      name: { equals: parsed.data.name, mode: 'insensitive' },
    },
    select: { id: true, name: true, slug: true },
  });
  if (nameTaken) {
    return StatusAction.success('Таке значення вже є', nameTaken);
  }

  let slug = resolved.slug;
  if (resolved.explicit) {
    const slugTaken = await prisma.productAttributeTerm.findFirst({
      where: { attributeId, slug },
      select: { id: true },
    });
    if (slugTaken) return StatusAction.error('Такий slug вже використовується');
  } else {
    const free = await nextFreeSlug(resolved.slug, async (candidate) => {
      const found = await prisma.productAttributeTerm.findFirst({
        where: { attributeId, slug: candidate },
        select: { id: true },
      });
      return Boolean(found);
    });
    if (!free) return StatusAction.error('Не вдалося створити slug');
    slug = free;
  }

  try {
    const term = await prisma.productAttributeTerm.create({
      data: { attributeId, name: parsed.data.name, slug },
      select: { id: true, name: true, slug: true },
    });
    revalidateAttributes(attributeId);
    log.info({ result: { attributeId, termId: term.id } }, 'Attribute term created');
    return StatusAction.success('Значення додано', term);
  } catch (error) {
    const handled = HandleError.handlePrismaError(error);
    const message = handled.code === 'P2002' ? 'Таке значення вже існує' : handled.message;
    log.error({ error: message, params: { attributeId } }, 'Create attribute term failed');
    return StatusAction.error(message);
  }
}

export async function updateAttributeTerm(
  attributeId: number,
  termId: number,
  data: AttributeFormValues,
): Promise<AttributeTermResult> {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'updateAttributeTerm' });
  if (isAdminUnauthorized(auth)) return auth;

  const parsed = attributeFormSchema.safeParse(data);
  if (!parsed.success) {
    return StatusAction.error(parsed.error.issues[0]?.message ?? 'Некоректні дані');
  }

  const resolved = resolveSlug(parsed.data.name, parsed.data.slug);
  if ('error' in resolved) return StatusAction.error(resolved.error);

  const current = await prisma.productAttributeTerm.findFirst({
    where: { id: termId, attributeId },
    select: { id: true },
  });
  if (!current) return StatusAction.error('Значення не знайдено');

  const nameTaken = await prisma.productAttributeTerm.findFirst({
    where: {
      attributeId,
      id: { not: termId },
      name: { equals: parsed.data.name, mode: 'insensitive' },
    },
    select: { id: true },
  });
  if (nameTaken) return StatusAction.error('Таке значення вже існує');

  const slug = resolved.explicit
    ? resolved.slug
    : await nextFreeSlug(resolved.slug, async (candidate) => {
        const found = await prisma.productAttributeTerm.findFirst({
          where: { attributeId, slug: candidate, id: { not: termId } },
          select: { id: true },
        });
        return Boolean(found);
      });

  if (!slug) return StatusAction.error('Не вдалося створити slug');
  if (resolved.explicit) {
    const slugTaken = await prisma.productAttributeTerm.findFirst({
      where: { attributeId, slug, id: { not: termId } },
      select: { id: true },
    });
    if (slugTaken) return StatusAction.error('Такий slug вже використовується');
  }

  try {
    const term = await prisma.productAttributeTerm.update({
      where: { id: termId },
      data: { name: parsed.data.name, slug },
      select: { id: true, name: true, slug: true },
    });
    revalidateAttributes(attributeId);
    log.info({ result: { attributeId, termId } }, 'Attribute term updated');
    return StatusAction.success('Значення оновлено', term);
  } catch (error) {
    const handled = HandleError.handlePrismaError(error);
    const message = handled.code === 'P2002' ? 'Таке значення вже існує' : handled.message;
    log.error({ error: message, params: { attributeId, termId } }, 'Update attribute term failed');
    return StatusAction.error(message);
  }
}

export async function deleteAttributeTerm(attributeId: number, termId: number) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'deleteAttributeTerm' });
  if (isAdminUnauthorized(auth)) return auth;

  try {
    const term = await prisma.productAttributeTerm.findFirst({
      where: { id: termId, attributeId },
      select: { id: true },
    });
    if (!term) return StatusAction.error('Значення не знайдено');

    await prisma.productAttributeTerm.delete({ where: { id: termId } });
    revalidateAttributes(attributeId);
    log.info({ result: { attributeId, termId } }, 'Attribute term deleted');
    return StatusAction.success('Значення видалено');
  } catch (error) {
    const handled = HandleError.handlePrismaError(error);
    log.error({ error: handled.message, params: { attributeId, termId } }, 'Delete attribute term failed');
    return StatusAction.error(handled.message);
  }
}
