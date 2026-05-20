import { RepairOrder } from "@prisma/client"

export type OrdersData = {
    orders: RepairOrder[]
    total: number
    totalPages: number
    pageSize: number
}