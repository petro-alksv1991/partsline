'use server';
import { prisma } from '@/lib/prisma';
import { HandleError } from '@/utils/common/handle-error.utils';
import { slugify } from '@/utils/common/slug.utils';
import { StatusAction } from '@/utils/common/status-action.utils';
import logger from '@/lib/logger';
import * as z from 'zod';
import { guardAdminMutation, isAdminUnauthorized } from '@/lib/auth';
import { PAGE_SIZE } from '@/utils/app-constants';

const schema = z.object({
  name: z.string({ message: 'Поле обовязкове імя' }).trim(),
});

function buildTree(categories: any, excludeId?: number): any[] {
  const map = new Map<number, any>();
  const roots: any[] = [];

  categories.forEach((cat) => {
    if (Number(cat.id) === Number(excludeId)) return;

    map.set(cat.id, { ...cat, children: [] });
  });

  map.forEach((cat) => {
    if (cat.parentId === null) {
      roots.push(cat);
    } else {
      const parent = map.get(cat.parentId);
      if (parent) {
        parent.children.push(cat);
      }
    }
  });

  const bySort = (a: any, b: any) =>
    a.sort !== b.sort ? a.sort - b.sort : a.name.localeCompare(b.name);

  roots.forEach((r) => r.children.sort(bySort));

  return roots.sort(bySort);
}

export async function getAllCategories() {
  const categories = await prisma.category.findMany({
    select: {
      id: true,
      name: true,
      parentId: true,
      sort: true,
    },
    orderBy: [{ sort: 'asc' }, { name: 'asc' }],
  });

  return buildTree(categories);
}

export async function getAllCategoriesExceptId(id: number) {
  const categories = await prisma.category.findMany({
    select: {
      id: true,
      name: true,
      parentId: true,
      sort: true,
    },
    orderBy: [{ sort: 'asc' }, { name: 'asc' }],
  });

  return buildTree(categories, id);
}

export async function getCategoriesPage(page: number) {
  const safePage = Math.max(1, Math.floor(page) || 1);
  const [roots, total] = await Promise.all([
    prisma.category.findMany({
      where: { parentId: null },
      include: { children: { orderBy: [{ sort: 'asc' }, { name: 'asc' }] } },
      orderBy: [{ sort: 'asc' }, { name: 'asc' }],
      take: PAGE_SIZE,
      skip: (safePage - 1) * PAGE_SIZE,
    }),
    prisma.category.count({ where: { parentId: null } }),
  ]);

  return { roots, total, pageSize: PAGE_SIZE };
}

export async function getCategoryById(id: number) {
  return await prisma.category.findUnique({ where: { id } });
}

export async function createCategory(formData: FormData) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'createCategory' });

  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'createCategory');
    return auth;
  }

  const name = String(formData.get('name')) || null;
  const slug = String(formData.get('slug') || slugify(name));
  const description = String(formData.get('description') ?? '').trim() || null;
  const image = (formData.get('image') as string) || null;
  const parentIdRaw = formData.get('parentId') as string | null;
  const showOnHome = !!formData.get('showOnHome');
  const sort = Number(formData.get('sort') || 0);

  log.info({ params: { name, slug, description, parentId: parentIdRaw, showOnHome, sort } }, 'Create category');

  const validate = schema.safeParse({ name });

  if (!validate.success) {
    const error = validate?.error?.issues[0]?.message;
    log.error({ error, params: { name } }, 'Validation failed');
    return StatusAction.error(error);
  }

  try {
    await prisma.category.create({
      data: {
        name,
        slug,
        description,
        image,
        showOnHome,
        sort,
        parentId: parentIdRaw ? Number(parentIdRaw) : null,
      },
    });
    log.info({ result: { name, slug } }, 'Category created');
    return StatusAction.success('Категорія успішно створена');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { name } }, 'Create category failed');
    return StatusAction.error(message);
  }
}

export async function updateCategory(formData: FormData, image: string, id: number) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'updateCategory' });

  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'updateCategory');
    return auth;
  }


  const name = String(formData.get('name')) || null;
  const slug = String(formData.get('slug') || slugify(name));
  const description = String(formData.get('description') ?? '').trim() || null;
  const imageField = formData.get('image');
  const parentIdRaw = formData.get('parentId') as string | null;
  const showOnHome = !!formData.get('showOnHome');
  const sort = Number(formData.get('sort') || 0);

  log.info(
    { params: { id, name, slug, description, parentId: parentIdRaw, showOnHome, sort } },
    'Update category',
  );

  let img: string | null;
  if (imageField === null) {
    img = image || null;
  } else {
    const s = String(imageField).trim();
    img = s === '' ? null : s;
  }

  if (parentIdRaw && parentIdRaw === id + '') {
    const error = 'Вибрана категорія не може бути нащадком поточної категорії';
    log.error({ error, params: { id } }, 'Validation failed');
    return StatusAction.error(error);
  }

  const validate = schema.safeParse({ name });

  if (!validate.success) {
    const error = validate?.error?.issues[0]?.message;
    log.error({ error, params: { id, name } }, 'Validation failed');
    return StatusAction.error(error);
  }

  try {
    await prisma.category.update({
      where: { id },
      data: {
        name,
        slug,
        description,
        image: img,
        showOnHome,
        sort,
        parentId: parentIdRaw ? Number(parentIdRaw) : null,
      },
    });
    log.info({ result: { id, name } }, 'Category updated');
    return StatusAction.success('Категорія успішно оновлена');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id, name } }, 'Update category failed');
    return StatusAction.error(message);
  }
}

export async function removeCategory(id: number) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'removeCategory' });
  log.info({ params: { id } }, 'Remove category');

  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'Remove category failed');
    return auth;
  }

  const category = await prisma.category.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          products: true,
          children: true,
        },
      },
    },
  });

  if (category._count.children > 0 || category._count.products > 0) {
    const error = 'Неможливо видалити.Категоря має нащадків або продукти';
    log.error(
      {
        error,
        params: { id, children: category._count.children, products: category._count.products },
      },
      'Remove category failed',
    );
    return await StatusAction.error(error);
  }

  try {
    await prisma.category.delete({ where: { id } });
    log.info({ result: { id } }, 'Category removed');
    return StatusAction.success('Категорія успішно видалена');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id } }, 'Remove category failed');
    return StatusAction.error(message);
  }
}
