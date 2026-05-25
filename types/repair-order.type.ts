import { RepairOrder, RepairOrderPart } from "@prisma/client"

export type RepairOrderWithParts = RepairOrder & {
  parts: RepairOrderPart[]
}

export type OrdersData = {
  orders: RepairOrder[]
  total: number
  totalPages: number
  pageSize: number
}