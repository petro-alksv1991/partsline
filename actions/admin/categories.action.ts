"use server";
import { prisma } from "@/lib/prisma";
import { HandleError } from "@/utils/handle-error.utils";
import { slugify } from "@/utils/slug.utils";
import { StatusAction } from "@/utils/status-action.utils";
import * as z from "zod";

const schema = z.object({
  name: z.string({ message: "Поле обовязкове імя" }).trim(),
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

  return roots;
}

export async function getAllCategories() {
  const categories = await prisma.category.findMany({
    select: {
      id: true,
      name: true,
      parentId: true,
    },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
  });

  return buildTree(categories);
}

export async function getAllCategoriesExceptId(id: number) {

   const categories = await prisma.category.findMany({
    select: {
      id: true,
      name: true,
      parentId: true,
    },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
  });

  return buildTree(categories, id);
}

export async function getCategoryById(id: number) {
  return await prisma.category.findUnique({ where: { id } });
}

export async function createCategory(formData: FormData) {
  const name = String(formData.get("name")) || null;
  const slug = String(formData.get("slug") || slugify(name));
  const image = (formData.get("image") as string) || null;
  const parentIdRaw = formData.get("parentId") as string | null;
  const showOnHome = !!formData.get("showOnHome");
  const sort = Number(formData.get("sort") || 0);

  const validate = schema.safeParse({
    name,
  });

  if (!validate.success) {
    return StatusAction.error(validate?.error?.issues[0]?.message);
  }

  try {
    await prisma.category.create({
      data: {
        name,
        slug,
        image,
        showOnHome,
        sort,
        parentId: parentIdRaw ? Number(parentIdRaw) : null,
      },
    });
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    return StatusAction.error(message);
  }
}

export async function updateCategory(
  formData: FormData,
  image: string,
  id: number,
) {
  const name = String(formData.get("name")) || null;
  const slug = String(formData.get("slug") || slugify(name));
  const imageRaw = (formData.get("image") as string) || null;
  const parentIdRaw = formData.get("parentId") as string | null;
  const showOnHome = !!formData.get("showOnHome");
  const sort = Number(formData.get("sort") || 0);

  let img: string = image || null;

  if (imageRaw !== null) {
    const s = String(imageRaw).trim();
    if (s !== "") img = s;
  }

  if (parentIdRaw && parentIdRaw === id + "") {
    return StatusAction.error(
      "Вибрана категорія не може бути нащадком поточної категорії",
    );
  }

  const validate = schema.safeParse({
    name,
  });

  if (!validate.success) {
    return StatusAction.error(validate?.error?.issues[0]?.message);
  }

  try {
    await prisma.category.update({
      where: { id },
      data: {
        name,
        slug,
        image: img,
        showOnHome,
        sort,
        parentId: parentIdRaw ? Number(parentIdRaw) : null,
      },
    });
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    return StatusAction.error(message);
  }
}

export async function removeCategory(id: number) {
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
    return await StatusAction.error(
      "Неможливо видалити.Категоря має нащадків або продукти",
    );
  }
  return await prisma.category.delete({ where: { id } });
}
