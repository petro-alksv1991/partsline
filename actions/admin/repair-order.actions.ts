"use server"

import { prisma } from "@/lib/prisma"
import { buildProductSearchWhere } from "@/actions/admin/product.action"
import { OrdersData } from "@/types/repair-order.type"
import { HandleError } from "@/utils/common/handle-error.utils"
import { StatusAction } from "@/utils/common/status-action.utils"
import { repairOrderSchema } from "@/validators/repair-order.schema"
import { RepairOrder } from "@prisma/client"
import { PAGE_SIZE } from "@/utils/app-constants"

export async function searchProductsForRepairOrder(query: string) {
  if (!query || query.trim().length < 1) return []

  const where = await buildProductSearchWhere(query)

  return prisma.product.findMany({
    where,
    select: { id: true, title: true },
  })
}

function buildRepairOrderWhere(isCompleted: boolean, search?: string) {
  const trimmed = search?.trim() ?? ''

  return {
    isCompleted,
    ...(trimmed
      ? {
          OR: [
            { phone: { contains: trimmed, mode: 'insensitive' as const } },
            { carNumber: { contains: trimmed, mode: 'insensitive' as const } },
          ],
        }
      : {}),
  }
}

export async function getRepairOrders(
  page: number,
  search?: string,
): Promise<OrdersData> {
  const where = buildRepairOrderWhere(false, search)

  const [orders, total] = await Promise.all([
    prisma.repairOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.repairOrder.count({ where }),
  ])

  return { orders, total, totalPages: Math.ceil(total / PAGE_SIZE), pageSize: PAGE_SIZE }
}

export async function getCompletedRepairOrders(
  page: number,
  search?: string,
): Promise<OrdersData> {
  const where = buildRepairOrderWhere(true, search)

  const [orders, total] = await Promise.all([
    prisma.repairOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.repairOrder.count({ where }),
  ])

  return { orders, total, totalPages: Math.ceil(total / PAGE_SIZE), pageSize: PAGE_SIZE }
}

export async function getRepairOrderById(id: number) {
  return prisma.repairOrder.findUnique({ where: { id } })
}

export async function createRepairOrder(data: Omit<RepairOrder, "id">) {
  try {
    const parsed = repairOrderSchema.safeParse(data)
    if (!parsed.success) {
      return StatusAction.error("Невірні дані форми")
    }

    await prisma.repairOrder.create({
      data: {
        carNumber: parsed.data.carNumber,
        name: parsed.data.name,
        phone: parsed.data.phone,
        comment: parsed.data.comment ?? null,
        isCompleted: parsed.data.isCompleted,
        parts: parsed.data.parts ?? [],
      },
    })

    return StatusAction.success("Кошторис успішно створено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}

export async function updateRepairOrder(id: number, data:Omit<RepairOrder, "id">) {
  try {
    const parsed = repairOrderSchema.safeParse(data)
    if (!parsed.success) {
      return StatusAction.error("Невірні дані форми")
    }

    await prisma.repairOrder.update({
      where: { id },
      data: {
        carNumber: parsed.data.carNumber,
        name: parsed.data.name,
        phone: parsed.data.phone,
        comment: parsed.data.comment ?? null,
        isCompleted: parsed.data.isCompleted,
        parts: parsed.data.parts ?? [],
      },
    })

    return StatusAction.success("Кошторис успішно оновлено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}

export async function deleteRepairOrder(id: number) {
  try {
    await prisma.repairOrder.delete({ where: { id } })
    return StatusAction.success("Кошторис успішно видалено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}

export async function restoreRepairOrder(id: number) {
  try {
    await prisma.repairOrder.update({
      where: { id },
      data: { isCompleted: false },
    })
    return StatusAction.success("Кошторис успішно відновлено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}
