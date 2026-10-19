'use server';

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import logger from "@/lib/logger";
import { deleteSchemeImage } from "@/lib/scheme-image";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";
import { normalizeCrossCodeValue } from "@/lib/cross-codes";
import { HandleError } from "@/utils/common/handle-error.utils";
import { StatusAction } from "@/utils/common/status-action.utils";
import { schemeSchema, type SchemeFormValues } from "@/validators/scheme.schema";

const crossCodeSelect = {
  id: true,
  crossCode: true,
  product: { select: { id: true, title: true } },
} as const;

export type SchemeCrossCodeOption = {
  id: number;
  crossCode: string;
  product: { id: number; title: string };
};

export async function getSchemeById(id: number) {
  return prisma.scheme.findUnique({
    where: { id },
    include: {
      schemeCar: {
        select: { id: true, brand: true, model: true, year: true, engineCode: true },
      },
      markers: {
        orderBy: { number: "asc" },
        include: { crossCodes: { include: { crossCode: { select: crossCodeSelect } } } },
      },
    },
  });
}

export async function searchSchemeCrossCodes(q: string) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const query = q.trim();
  const norm = normalizeCrossCodeValue(query);
  if (!query) return StatusAction.success("", [] as SchemeCrossCodeOption[]);

  const rows: SchemeCrossCodeOption[] = await prisma.productCrossCode.findMany({
    where: {
      OR: [
        { crossCode: { contains: query, mode: "insensitive" } },
        ...(norm ? [{ normalized: { contains: norm } }] : []),
      ],
    },
    select: crossCodeSelect,
    orderBy: [{ crossCode: "asc" }, { id: "asc" }],
    take: 30,
  });
  return StatusAction.success("", rows);
}

/** Codes can disappear between loading the editor and saving: such links are dropped. */
async function toMarkerCreates(markers: SchemeFormValues["markers"]) {
  const ids = [...new Set(markers.flatMap((m) => m.crossCodeIds))];
  const existing = ids.length
    ? await prisma.productCrossCode.findMany({ where: { id: { in: ids } }, select: { id: true } })
    : [];
  const known = new Set(existing.map((row) => row.id));

  return markers.map((m, index) => ({
    number: index + 1,
    labelX: m.labelX,
    labelY: m.labelY,
    pointX: m.pointX,
    pointY: m.pointY,
    crossCodes: {
      create: [...new Set(m.crossCodeIds)]
        .filter((id) => known.has(id))
        .map((crossCodeId) => ({ crossCodeId })),
    },
  }));
}

export async function createScheme(schemeCarId: number, values: SchemeFormValues) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: "createScheme" });
  const parsed = schemeSchema.safeParse(values);
  if (!parsed.success) {
    const error = parsed.error.issues[0]?.message;
    log.error({ error }, "Validation failed");
    return StatusAction.error(error);
  }

  if (!Number.isInteger(schemeCarId) || schemeCarId <= 0) {
    return StatusAction.error("Авто не знайдено");
  }

  const { imageUrl, categoryId, markers } = parsed.data;
  log.info({ params: { schemeCarId, categoryId, imageUrl, markerCount: markers.length } }, "Create scheme");

  try {
    const [car, category] = await Promise.all([
      prisma.schemeCar.findUnique({ where: { id: schemeCarId }, select: { id: true } }),
      prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } }),
    ]);
    if (!car) return StatusAction.error("Авто не знайдено");
    if (!category) return StatusAction.error("Категорію не знайдено");

    const scheme = await prisma.scheme.create({
      data: {
        schemeCarId,
        categoryId,
        imageUrl,
        markers: { create: await toMarkerCreates(markers) },
      },
      select: { id: true },
    });
    revalidatePath("/admin/schemes");
    log.info({ result: { id: scheme.id } }, "Scheme created");
    return StatusAction.success("Схему створено", { id: scheme.id });
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { schemeCarId, imageUrl } }, "Create scheme failed");
    return StatusAction.error(message);
  }
}

export async function updateScheme(id: number, values: SchemeFormValues) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: "updateScheme" });
  const parsed = schemeSchema.safeParse(values);
  if (!parsed.success) {
    const error = parsed.error.issues[0]?.message;
    log.error({ error, params: { id } }, "Validation failed");
    return StatusAction.error(error);
  }

  const { imageUrl, categoryId, markers } = parsed.data;
  log.info({ params: { id, categoryId, markerCount: markers.length } }, "Update scheme");

  try {
    const [previous, category] = await Promise.all([
      prisma.scheme.findUnique({ where: { id }, select: { imageUrl: true } }),
      prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } }),
    ]);
    if (!previous) return StatusAction.error("Схему не знайдено");
    if (!category) return StatusAction.error("Категорію не знайдено");

    await prisma.scheme.update({
      where: { id },
      data: {
        imageUrl,
        categoryId,
        markers: { deleteMany: {}, create: await toMarkerCreates(markers) },
      },
    });

    if (previous.imageUrl !== imageUrl) await deleteSchemeImage(previous.imageUrl);

    revalidatePath("/admin/schemes");
    revalidatePath(`/admin/schemes/${id}`);
    log.info({ result: { id } }, "Scheme updated");
    return StatusAction.success("Схему збережено");
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id } }, "Update scheme failed");
    return StatusAction.error(message);
  }
}

export async function removeScheme(id: number) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: "removeScheme" });
  log.info({ params: { id } }, "Remove scheme");
  try {
    const scheme = await prisma.scheme.delete({ where: { id }, select: { imageUrl: true } });
    await deleteSchemeImage(scheme.imageUrl);
    revalidatePath("/admin/schemes");
    log.info({ result: { id } }, "Scheme removed");
    return StatusAction.success("Схему видалено");
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id } }, "Remove scheme failed");
    return StatusAction.error(message);
  }
}
