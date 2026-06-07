"use server"

import { prisma } from "@/lib/prisma"
import { buildProductSearchWhere } from "@/actions/admin/product.action"
import { OrdersData, type RepairOrderWithParts } from "@/types/repair-order.type"
import { PriceUtils } from "@/utils/common/price.utils"
import { HandleError } from "@/utils/common/handle-error.utils"
import { StatusAction } from "@/utils/common/status-action.utils"
import {
  repairOrderSchema,
  type RepairOrderFormValues,
  type RepairOrderPartInput,
} from "@/validators/repair-order.schema"
import { PAGE_SIZE } from "@/utils/app-constants"
import type { Prisma } from "@prisma/client"
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth"

type RepairOrderPartStockInput = Pick<RepairOrderPartInput, "productId" | "qty">

function countPartsByProductId(parts: RepairOrderPartStockInput[]) {
  const counts = new Map<number, number>()

  for (const part of parts) {
    if (part.productId == null) continue
    counts.set(part.productId, (counts.get(part.productId) ?? 0) + part.qty)
  }

  return counts
}

async function adjustPartsStock(
  tx: Prisma.TransactionClient,
  parts: RepairOrderPartStockInput[],
  direction: "deduct" | "restore",
) {
  const counts = countPartsByProductId(parts)

  for (const [productId, qty] of counts) {
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { quantityStore: true },
    })

    if (!product) continue

    const currentQty = Number(product.quantityStore ?? 0)
    const newQty =
      direction === "deduct"
        ? Math.max(0, currentQty - qty)
        : currentQty + qty

    await tx.product.update({
      where: { id: productId },
      data: { quantityStore: newQty },
    })
  }
}

function buildPartsCreateInput(parts: RepairOrderPartInput[]) {
  return parts.map((part) => ({
    productId: part.productId ?? null,
    title: part.title,
    qty: part.qty,
    price: part.price,
  }))
}

export async function searchProductsForRepairOrder(query: string) {
  if (!query || query.trim().length < 1) return []

  const where = await buildProductSearchWhere(query)

  const products = await prisma.product.findMany({
    where,
    select: { id: true, title: true, quantityStore: true, price: true },
  })

  return PriceUtils.transformDecimal(products)
}

function buildRepairOrderWhere(isCompleted: boolean, search?: string) {
  const trimmed = search?.trim() ?? ""

  return {
    isCompleted,
    ...(trimmed
      ? {
          OR: [
            { phone: { contains: trimmed, mode: "insensitive" as const } },
            { carNumber: { contains: trimmed, mode: "insensitive" as const } },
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

export async function getRepairOrderById(id: number): Promise<RepairOrderWithParts | null> {
  const order = await prisma.repairOrder.findUnique({
    where: { id },
    include: {
      parts: {
        orderBy: { id: "asc" },
        include: {
          product: {
            select: { quantityStore: true, price: true },
          },
        },
      },
    },
  })

  return order ? PriceUtils.transformDecimal(order) : null
}

export async function createRepairOrder(data: RepairOrderFormValues) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  try {
    const parsed = repairOrderSchema.safeParse(data)
    if (!parsed.success) {
      return StatusAction.error("Невірні дані форми")
    }

    await prisma.$transaction(async (tx) => {
      await tx.repairOrder.create({
        data: {
          carNumber: parsed.data.carNumber,
          name: parsed.data.name,
          phone: parsed.data.customer_phone,
          comment: parsed.data.comment ?? null,
          isCompleted: parsed.data.isCompleted,
          parts: {
            create: buildPartsCreateInput(parsed.data.parts),
          },
        },
      })

      if (parsed.data.isCompleted) {
        await adjustPartsStock(tx, parsed.data.parts, "deduct")
      }
    })

    return StatusAction.success("Кошторис успішно створено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}

export async function updateRepairOrder(id: number, data: RepairOrderFormValues) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  try {
    const parsed = repairOrderSchema.safeParse(data)
    if (!parsed.success) {
      return StatusAction.error("Невірні дані форми")
    }

    const existing = await prisma.repairOrder.findUnique({
      where: { id },
      include: { parts: true },
    })

    if (!existing) {
      return StatusAction.error("Кошторис не знайдено")
    }

    const wasCompleted = existing.isCompleted
    const nowCompleted = parsed.data.isCompleted
    const existingParts = existing.parts.map((part) => ({
      productId: part.productId,
      title: part.title,
      qty: part.qty,
    }))

    await prisma.$transaction(async (tx) => {
      if (!wasCompleted && nowCompleted) {
        await adjustPartsStock(tx, parsed.data.parts, "deduct")
      } else if (wasCompleted && !nowCompleted) {
        await adjustPartsStock(tx, existingParts, "restore")
      }

      await tx.repairOrderPart.deleteMany({ where: { repairOrderId: id } })

      await tx.repairOrder.update({
        where: { id },
        data: {
          carNumber: parsed.data.carNumber,
          name: parsed.data.name,
          phone: parsed.data.customer_phone,
          comment: parsed.data.comment ?? null,
          isCompleted: parsed.data.isCompleted,
          parts: {
            create: buildPartsCreateInput(parsed.data.parts),
          },
        },
      })
    })

    return StatusAction.success("Кошторис успішно оновлено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}

export async function deleteRepairOrder(id: number) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  try {
    await prisma.repairOrder.delete({ where: { id } })
    return StatusAction.success("Кошторис успішно видалено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}

export async function restoreRepairOrder(id: number) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  try {
    const existing = await prisma.repairOrder.findUnique({
      where: { id },
      include: { parts: true },
    })

    if (!existing) {
      return StatusAction.error("Кошторис не знайдено")
    }

    const existingParts = existing.parts.map((part) => ({
      productId: part.productId,
      title: part.title,
      qty: part.qty,
    }))

    await prisma.$transaction(async (tx) => {
      if (existing.isCompleted) {
        await adjustPartsStock(tx, existingParts, "restore")
      }

      await tx.repairOrder.update({
        where: { id },
        data: { isCompleted: false },
      })
    })

    return StatusAction.success("Кошторис успішно відновлено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    return StatusAction.error(message)
  }
}
