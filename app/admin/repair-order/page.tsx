"use client"

import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import type { RepairOrder } from "@prisma/client"
import { DataTable, type DataTableColumn, type DataTablePagination } from "@/components/common/DataTable"
import { getRepairOrders } from "../../../actions/admin/repair-order.actions"
import { OrdersData } from "@/types/repair-order.type"
import Link from "next/link"

const columns: DataTableColumn<RepairOrder>[] = [
  {
    header: "#",
    headerClassName: "w-12",
    cell: (o) => <span className="text-muted-foreground">{o.id}</span>,
  },
  {
    header: "Ім'я",
    cell: (o) => <span className="font-medium">{o.name}</span>,
  },
  {
    header: "Телефон",
    cell: (o) => o.phone,
  },
  {
    header: "Номер авто",
    cell: (o) => o.carNumber,
  },
]

export default function RepairOrderPage() {
  const searchParams = useSearchParams()
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1)
  const search = searchParams.get("search")?.trim() ?? ""

  const [data, setData] = useState<OrdersData | null>(null)

  useEffect(() => {
    getRepairOrders(page).then(setData)
  }, [page, search])

  const pagination: DataTablePagination | undefined = data
    ? {
        page,
        totalPages: data.totalPages,
        total: data.total,
        pageSize: data.pageSize,
        pageHref: (p) => {
          const params = new URLSearchParams()
          if (p > 1) params.set("page", String(p))
          if (search) params.set("search", search)
          const qs = params.toString()
          return `/admin/repair-order${qs ? `?${qs}` : ""}`
        },
      }
    : undefined

  return (
    <div className="space-y-4">
    <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Кошторис</h1>
        <div className="flex items-center gap-3">
          Пошук
          <Link
            href="/admin/repair-order/new"
            className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
          >
            Створити кошторис
          </Link>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={data?.orders ?? []}
        emptyMessage={search ? "Нічого не знайдено" : "Поки немає кошторисів"}
        pagination={pagination}
      />
    </div>
  )
}
