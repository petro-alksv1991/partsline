"use server"

import { prisma } from "@/lib/prisma"
import { PAGE_SIZE } from "@/utils/app-constants"
import type { DossiersData, DossierWithMaintenances } from "@/types/dossier.type"

function buildDossierWhere(search?: string) {
  const trimmed = search?.trim() ?? ""

  return trimmed
    ? {
        OR: [
          { carBrand: { contains: trimmed, mode: "insensitive" as const } },
          { carNumber: { contains: trimmed, mode: "insensitive" as const } },
          { phone: { contains: trimmed, mode: "insensitive" as const } },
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
