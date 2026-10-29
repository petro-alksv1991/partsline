"use client"

import { useState } from "react"
import moment from "moment"
import "moment/locale/fr"
import { ChevronRight } from "lucide-react"
import type { ProductSaleListItem } from "@/types/product-sale.type"
import type { DataTablePagination } from "@/components/common/DataTable"
import { ProductInfoModal } from "@/components/product-sale/ProductInfoModal"
import { ProductSaleTable } from "@/components/product-sale/ProductSaleTable"
import type { SaleItem } from "@/components/product-sale/types"
import { PriceUtils } from "@/utils/common/price.utils"
import { toBusinessTime } from "@/utils/common/business-time.utils"
import { buttonVariants } from "@/components/ui/button"
import { Collapsible, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"

const COLUMN_COUNT = 4

type SalesTableProps = {
  sales: ProductSaleListItem[]
  emptyMessage: string
  pagination?: DataTablePagination
}

export function SalesTable({
  sales,
  emptyMessage,
  pagination,
}: SalesTableProps) {
  const [expandedIds, setExpandedIds] = useState<number[]>([])
  const [selectedItem, setSelectedItem] = useState<SaleItem | null>(null)

  function onExpandedChange(id: number, open: boolean) {
    setExpandedIds((current) =>
      open ? [...current, id] : current.filter((item) => item !== id),
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow className="border-t-0">
              <TableHead className="w-10" />
              <TableHead className="w-20">#</TableHead>
              <TableHead>Дата створення</TableHead>
              <TableHead className="w-40">Сума продажу</TableHead>
            </TableRow>
          </TableHeader>
          {sales.length === 0 ? (
            <TableBody>
              <TableRow className="border-t-0 hover:bg-transparent">
                <TableCell colSpan={COLUMN_COUNT} className="py-6 text-center text-muted-foreground">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            </TableBody>
          ) : (
            sales.map((sale) => (
              <SaleRow
                key={sale.id}
                sale={sale}
                open={expandedIds.includes(sale.id)}
                onOpenChange={(open) => onExpandedChange(sale.id, open)}
                onSelectItem={setSelectedItem}
              />
            ))
          )}
        </Table>
      </div>
      {pagination && pagination.totalPages > 1 && <SalesPagination pagination={pagination} />}
      <ProductInfoModal item={selectedItem} onClose={() => setSelectedItem(null)} />
    </div>
  )
}

function SaleRow({
  sale,
  open,
  onOpenChange,
  onSelectItem,
}: {
  sale: ProductSaleListItem
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectItem: (item: SaleItem) => void
}) {
  const items = toSaleItems(sale.items)

  return (
    <Collapsible open={open} onOpenChange={onOpenChange} render={<tbody />}>
      <TableRow
        className="cursor-pointer hover:bg-muted/50"
        onClick={() => onOpenChange(!open)}
      >
        <TableCell>
          <CollapsibleTrigger
            aria-label={open ? "Згорнути продаж" : "Розгорнути продаж"}
            className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
            onClick={(event) => event.stopPropagation()}
          >
            <ChevronRight className={cn("transition-transform", open && "rotate-90")} />
          </CollapsibleTrigger>
        </TableCell>
        <TableCell>
          <span className="text-muted-foreground">{sale.id}</span>
        </TableCell>
        <TableCell>
          {moment(toBusinessTime(sale.createdAt)).locale("fr").format("DD-MM-YYYY HH:mm")}
        </TableCell>
        <TableCell className="tabular-nums">
          {PriceUtils.formatPrice(sale.totalAmount)}
        </TableCell>
      </TableRow>
      {open && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={COLUMN_COUNT} className="bg-muted/30 p-4">
            <ProductSaleTable items={items} readOnly onSelectItem={onSelectItem} />
          </TableCell>
        </TableRow>
      )}
    </Collapsible>
  )
}

function toSaleItems(items: ProductSaleListItem["items"]): SaleItem[] {
  return items.map((item) => ({
    uid: String(item.id),
    productId: null,
    title: item.title,
    price: item.price,
    quantity: item.quantity,
    quantityStore: item.quantity,
    image: item.image,
  }))
}

function SalesPagination({ pagination }: { pagination: DataTablePagination }) {
  const from = pagination.total > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0
  const to = Math.min(pagination.page * pagination.pageSize, pagination.total)
  const pageItems = Array.from({ length: pagination.totalPages }, (_, i) => i + 1)
    .filter((p) => p === 1 || p === pagination.totalPages || Math.abs(p - pagination.page) <= 1)
    .reduce<(number | "ellipsis")[]>((acc, p, idx, arr) => {
      if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("ellipsis")
      acc.push(p)
      return acc
    }, [])

  return (
    <div className="flex flex-col gap-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <span>
        Показано {from}–{to} з {pagination.total}
      </span>
      <Pagination className="mx-0 w-auto justify-center overflow-x-auto sm:justify-end">
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              href={pagination.pageHref(pagination.page - 1)}
              text="Попередня"
              aria-disabled={pagination.page <= 1}
              className={pagination.page <= 1 ? "pointer-events-none opacity-50" : ""}
            />
          </PaginationItem>
          {pageItems.map((item, idx) =>
            item === "ellipsis" ? (
              <PaginationItem key={`e-${idx}`}>
                <PaginationEllipsis />
              </PaginationItem>
            ) : (
              <PaginationItem key={item}>
                <PaginationLink href={pagination.pageHref(item)} isActive={item === pagination.page}>
                  {item}
                </PaginationLink>
              </PaginationItem>
            ),
          )}
          <PaginationItem>
            <PaginationNext
              href={pagination.pageHref(pagination.page + 1)}
              text="Наступна"
              aria-disabled={pagination.page >= pagination.totalPages}
              className={pagination.page >= pagination.totalPages ? "pointer-events-none opacity-50" : ""}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  )
}
