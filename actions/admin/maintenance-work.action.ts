"use server"

import { prisma } from "@/lib/prisma"
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth"
import { HandleError } from "@/utils/common/handle-error.utils"
import { StatusAction } from "@/utils/common/status-action.utils"
import {
  maintenanceWorkSchema,
  type MaintenanceWorkFormValues,
} from "@/validators/maintenance-work.schema"
import type { Dossier, DossierMaintenance, DossierWork } from "@prisma/client"

export type MaintenanceWithDossier = DossierMaintenance & {
  works: (DossierWork & { categories: { id: number }[] })[]
  dossier: Dossier
}

function buildWorksCreateInput(works: MaintenanceWorkFormValues["works"]) {
  return works.map((work) => ({
    description: work.description,
    images: work.images,
    categories: {
      connect: [...new Set(work.categoryIds)].map((id) => ({ id })),
    },
  }))
}

async function hasUnknownCategories(works: MaintenanceWorkFormValues["works"]) {
  const ids = [...new Set(works.flatMap((work) => work.categoryIds))]
  if (ids.length === 0) return false
  const count = await prisma.maintenanceCategory.count({ where: { id: { in: ids } } })
  return count !== ids.length
}

export async function getMaintenanceById(
  id: number,
): Promise<MaintenanceWithDossier | null> {
  return prisma.dossierMaintenance.findUnique({
    where: { id },
    include: {
      works: { include: { categories: { select: { id: true } } } },
      dossier: true,
    },
  })
}

export async function createMaintenance(
  dossierId: number,
  data: MaintenanceWorkFormValues,
) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  const parsed = maintenanceWorkSchema.safeParse(data)
  if (!parsed.success) {
    const message = parsed.error.issues.map((e) => e.message).join(", ")
    return StatusAction.error(message)
  }

  try {
    const dossier = await prisma.dossier.findUnique({ where: { id: dossierId } })
    if (!dossier) {
      return StatusAction.error("Досьє не знайдено")
    }
    if (await hasUnknownCategories(parsed.data.works)) {
      return StatusAction.error("Категорію не знайдено")
    }

    await prisma.dossierMaintenance.create({
      data: {
        dossierId,
        performedAt: new Date(),
        mileage: parsed.data.mileage,
        works: {
          create: buildWorksCreateInput(parsed.data.works),
        },
      },
    })

    await prisma.dossier.update({
      where: { id: dossierId },
      data: { updatedAt: new Date() },
    })

    return StatusAction.success("ТО успішно додано", { dossierId })
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}

export async function updateMaintenance(
  id: number,
  data: MaintenanceWorkFormValues,
) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  const parsed = maintenanceWorkSchema.safeParse(data)
  if (!parsed.success) {
    const message = parsed.error.issues.map((e) => e.message).join(", ")
    return StatusAction.error(message)
  }

  try {
    const existing = await prisma.dossierMaintenance.findUnique({ where: { id } })
    if (!existing) {
      return StatusAction.error("ТО не знайдено")
    }
    if (await hasUnknownCategories(parsed.data.works)) {
      return StatusAction.error("Категорію не знайдено")
    }

    await prisma.dossierMaintenance.update({
      where: { id },
      data: {
        mileage: parsed.data.mileage,
        works: {
          deleteMany: {},
          create: buildWorksCreateInput(parsed.data.works),
        },
      },
    })

    await prisma.dossier.update({
      where: { id: existing.dossierId },
      data: { updatedAt: new Date() },
    })

    return StatusAction.success("ТО успішно оновлено", { dossierId: existing.dossierId })
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}

export async function deleteMaintenance(id: number) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  try {
    const existing = await prisma.dossierMaintenance.findUnique({ where: { id } })
    if (!existing) {
      return StatusAction.error("ТО не знайдено")
    }

    await prisma.dossierMaintenance.delete({ where: { id } })
    return StatusAction.success("ТО успішно видалено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}
