"use server"

import { prisma } from "@/lib/prisma"
import { PAGE_SIZE } from "@/utils/app-constants"
import type {
  DossierAutocompleteItem,
  DossiersData,
  DossierWithMaintenances,
} from "@/types/dossier.type"
import { dossierSchema, type DossierFormValues } from "@/validators/dossier.schema"
import { StatusAction } from "@/utils/common/status-action.utils"
import { HandleError } from "@/utils/common/handle-error.utils"
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth"
import { deleteDossierImages, dossierImageKey } from "@/lib/dossier-image"

function parseDossier(data: DossierFormValues) {
  const parsed = dossierSchema.safeParse(data)
  if (!parsed.success) {
    return { error: parsed.error.issues.map((e) => e.message).join(", ") }
  }
  if (parsed.data.images.some((url) => !dossierImageKey(url))) {
    return { error: "Недозволене посилання на зображення" }
  }
  return { data: parsed.data }
}

function buildDossierWhere(search?: string) {
  const trimmed = search?.trim() ?? ""

  return trimmed
    ? {
        OR: [
          { carNumber: { contains: trimmed, mode: "insensitive" as const } },
          { phone: { contains: trimmed, mode: "insensitive" as const } },
          { vin: { contains: trimmed, mode: "insensitive" as const } },
        ],
      }
    : {}
}

export async function getDossiers(
  page: number,
  search?: string,
): Promise<DossiersData> {
  const where = buildDossierWhere(search)

  const [dossiers, total] = await Promise.all([
    prisma.dossier.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      include: {
        maintenances: {
          orderBy: { performedAt: "desc" },
          include: { works: true },
        },
      },
    }),
    prisma.dossier.count({ where }),
  ])

  return {
    dossiers,
    total,
    totalPages: Math.ceil(total / PAGE_SIZE),
    pageSize: PAGE_SIZE,
  }
}

export async function searchDossiersForAutocomplete(
  query: string,
  field: "carNumber" | "phone",
): Promise<DossierAutocompleteItem[]> {
  const trimmed = query.trim()
  if (trimmed.length < 2) return []

  const where =
    field === "carNumber"
      ? { carNumber: { contains: trimmed, mode: "insensitive" as const } }
      : { phone: { contains: trimmed, mode: "insensitive" as const } }

  return prisma.dossier.findMany({
    where,
    select: { id: true, carBrand: true, carNumber: true, phone: true },
    orderBy: { updatedAt: "desc" },
    take: 8,
  })
}

export async function getDossierById(
  id: number,
): Promise<DossierWithMaintenances | null> {
  return prisma.dossier.findUnique({
    where: { id },
    include: {
      maintenances: {
        orderBy: { performedAt: "desc" },
        include: { works: true },
      },
    },
  })
}

export async function createDossier(data: DossierFormValues) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  const parsed = parseDossier(data)
  if (!parsed.data) return StatusAction.error(parsed.error)

  try {
    await prisma.dossier.create({
      data: {
        carBrand: parsed.data.carBrand,
        carNumber: parsed.data.carNumber,
        phone: parsed.data.phone,
        vin: parsed.data.vin || null,
        images: parsed.data.images,
      },
    })

    return StatusAction.success("Досьє успішно створено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}

export async function updateDossier(id: number, data: DossierFormValues) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  const parsed = parseDossier(data)
  if (!parsed.data) return StatusAction.error(parsed.error)

  try {
    const existing = await prisma.dossier.findUnique({ where: { id } })
    if (!existing) {
      return StatusAction.error("Досьє не знайдено")
    }

    await prisma.dossier.update({
      where: { id },
      data: {
        carBrand: parsed.data.carBrand,
        carNumber: parsed.data.carNumber,
        phone: parsed.data.phone,
        vin: parsed.data.vin || null,
        images: parsed.data.images,
      },
    })

    const removed = existing.images.filter(
      (url) => !parsed.data.images.includes(url),
    )
    await deleteDossierImages(removed)

    return StatusAction.success("Досьє успішно оновлено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}

export async function deleteDossier(id: number) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  try {
    const deleted = await prisma.dossier.delete({
      where: { id },
      select: { images: true },
    })
    await deleteDossierImages(deleted.images)
    return StatusAction.success("Досьє успішно видалено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}
