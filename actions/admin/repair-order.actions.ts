"use server"

import { prisma } from "@/lib/prisma"
import { buildProductSearchWhere } from "@/lib/product-search"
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
import logger from "@/lib/logger"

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
  const log = logger.child({ action: "searchProductsForRepairOrder" })

  log.info({ params: { query } }, "Search products for repair order")

  const where = await buildProductSearchWhere(query ?? "")

  const products = await prisma.product.findMany({
    where,
    select: {
      id: true,
      title: true,
      quantityStore: true,
      price: true,
      images: { take: 1, select: { url: true } },
    },
    orderBy: { title: "asc" },
    take: 100,
  })

  log.info({ result: { count: products.length } }, "Products found")

  return PriceUtils.transformDecimal(
    products.map(({ images, ...product }) => ({
      ...product,
      image: images[0]?.url ?? null,
    })),
  )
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
  const log = logger.child({ action: "getRepairOrders" })
  log.info({ params: { page, search } }, "Fetch repair orders")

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

  log.info({ result: { total, page } }, "Repair orders fetched")

  return { orders, total, totalPages: Math.ceil(total / PAGE_SIZE), pageSize: PAGE_SIZE }
}

export async function getCompletedRepairOrders(
  page: number,
  search?: string,
): Promise<OrdersData> {
  const log = logger.child({ action: "getCompletedRepairOrders" })
  log.info({ params: { page, search } }, "Fetch completed repair orders")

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

  log.info({ result: { total, page } }, "Completed repair orders fetched")

  return { orders, total, totalPages: Math.ceil(total / PAGE_SIZE), pageSize: PAGE_SIZE }
}

export async function getRepairOrderById(id: number): Promise<RepairOrderWithParts | null> {
  const log = logger.child({ action: "getRepairOrderById" })
  log.info({ params: { id } }, "Fetch repair order by id")
  const order = await prisma.repairOrder.findUnique({
    where: { id },
    include: {
      parts: {
        orderBy: { id: "asc" },
        include: {
          product: {
            select: {
              quantityStore: true,
              price: true,
              images: { take: 1, select: { url: true } },
            },
          },
        },
      },
    },
  })

  log.info({ result: { id, found: !!order } }, "Repair order fetched")

  return order ? PriceUtils.transformDecimal(order) : null
}

export async function createRepairOrder(data: RepairOrderFormValues) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  const log = logger.child({ action: "createRepairOrder" })
  log.info(
    {
      params: {
        carNumber: data.carNumber,
        name: data.name,
        isCompleted: data.isCompleted,
        isOrdered: data.isOrdered,
        partsCount: data.parts.length,
      },
    },
    "Create repair order",
  )

  try {
    const parsed = repairOrderSchema.safeParse(data)
    if (!parsed.success) {
      log.error({ error: parsed.error.flatten() }, "Validation failed")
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
          isOrdered: parsed.data.isOrdered,
          parts: {
            create: buildPartsCreateInput(parsed.data.parts),
          },
        },
      })

      if (parsed.data.isCompleted) {
        await adjustPartsStock(tx, parsed.data.parts, "deduct")
      }
    })

    log.info(
      {
        result: {
          carNumber: parsed.data.carNumber,
          isCompleted: parsed.data.isCompleted,
          partsCount: parsed.data.parts.length,
        },
      },
      "Repair order created",
    )

    return StatusAction.success("Кошторис успішно створено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    log.error({ error: message, params: { carNumber: data.carNumber } }, "Create repair order failed")
    return StatusAction.error(message)
  }
}

export async function updateRepairOrder(id: number, data: RepairOrderFormValues) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  const log = logger.child({ action: "updateRepairOrder" })
  log.info(
    {
      params: {
        id,
        carNumber: data.carNumber,
        isCompleted: data.isCompleted,
        isOrdered: data.isOrdered,
        partsCount: data.parts.length,
      },
    },
    "Update repair order",
  )

  try {
    const parsed = repairOrderSchema.safeParse(data)
    if (!parsed.success) {
      log.error({ error: parsed.error.flatten(), params: { id } }, "Validation failed")
      return StatusAction.error("Невірні дані форми")
    }

    const existing = await prisma.repairOrder.findUnique({
      where: { id },
      include: { parts: true },
    })

    if (!existing) {
      log.error({ error: "Not found", params: { id } }, "Repair order not found")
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
          isOrdered: parsed.data.isOrdered,
          parts: {
            create: buildPartsCreateInput(parsed.data.parts),
          },
        },
      })
    })

    log.info(
      {
        result: {
          id,
          wasCompleted,
          nowCompleted,
          partsCount: parsed.data.parts.length,
        },
      },
      "Repair order updated",
    )

    return StatusAction.success("Кошторис успішно оновлено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    log.error({ error: message, params: { id } }, "Update repair order failed")
    return StatusAction.error(message)
  }
}

export async function deleteRepairOrder(id: number) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  const log = logger.child({ action: "deleteRepairOrder" })
  log.info({ params: { id } }, "Delete repair order")

  try {
    await prisma.repairOrder.delete({ where: { id } })
    log.info({ result: { id } }, "Repair order deleted")
    return StatusAction.success("Кошторис успішно видалено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    log.error({ error: message, params: { id } }, "Delete repair order failed")
    return StatusAction.error(message)
  }
}

export async function restoreRepairOrder(id: number) {
  const auth = await guardAdminMutation()
  if (isAdminUnauthorized(auth)) return auth

  const log = logger.child({ action: "restoreRepairOrder" })
  log.info({ params: { id } }, "Restore repair order")

  try {
    const existing = await prisma.repairOrder.findUnique({
      where: { id },
      include: { parts: true },
    })

    if (!existing) {
      log.error({ error: "Not found", params: { id } }, "Repair order not found")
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

    log.info(
      { result: { id, wasCompleted: existing.isCompleted } },
      "Repair order restored",
    )

    return StatusAction.success("Кошторис успішно відновлено")
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message
    log.error({ error: message, params: { id } }, "Restore repair order failed")
    return StatusAction.error(message)
  }
}
