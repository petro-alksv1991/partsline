"use server"

import { prisma } from "@/lib/prisma"
import { OrdersData } from "@/types/repair-order.type"

const PAGE_SIZE = 20

export async function getRepairOrders(
  page: number,
): Promise<OrdersData> {
  const where = {
    isCompleted: false,
  }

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
