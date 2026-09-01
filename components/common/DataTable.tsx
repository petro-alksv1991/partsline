"use client"

import React from "react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"

export type DataTableColumn<T> = {
  header: string
  headerClassName?: string
  cell: (row: T) => React.ReactNode
  cellClassName?: string
}

export type DataTablePagination = {
  page: number
  totalPages: number
  total: number
  pageSize: number
  pageHref: (p: number) => string
}

type DataTableProps<T> = {
  columns: DataTableColumn<T>[]
  data: T[]
  emptyMessage?: string
  pagination?: DataTablePagination
  getRowKey?: (row: T, index: number) => string | number
  onRowClick?: (row: T) => void
  rowClassName?: string | ((row: T) => string | undefined)
}

export function DataTable<T>({
  columns,
  data,
  emptyMessage = "Немає даних",
  pagination,
  getRowKey,
  onRowClick,
  rowClassName,
}: DataTableProps<T>) {
  const showPagination = !!pagination && pagination.totalPages > 1

  const from =
    pagination && pagination.total > 0
      ? (pagination.page - 1) * pagination.pageSize + 1
      : 0
  const to = pagination
    ? Math.min(pagination.page * pagination.pageSize, pagination.total)
    : 0

  const pageItems =
    pagination &&
    Array.from({ length: pagination.totalPages }, (_, i) => i + 1)
      .filter(
        (p) =>
          p === 1 ||
          p === pagination.totalPages ||
          Math.abs(p - pagination.page) <= 1
      )
      .reduce<(number | "ellipsis")[]>((acc, p, idx, arr) => {
        if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("ellipsis")
        acc.push(p)
        return acc
      }, [])

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow className="border-t-0">
              {columns.map((col, idx) => (
                <TableHead key={idx} className={col.headerClassName}>
                  {col.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((row, idx) => {
              const extraRowClassName =
                typeof rowClassName === "function"
                  ? rowClassName(row)
                  : rowClassName

              return (
                <TableRow
                  key={getRowKey?.(row, idx) ?? idx}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={[
                    onRowClick ? "cursor-pointer hover:bg-muted/50" : undefined,
                    extraRowClassName,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {columns.map((col, colIdx) => (
                    <TableCell key={colIdx} className={col.cellClassName}>
                      {col.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              )
            })}
            {data.length === 0 && (
              <TableRow className="border-t-0 hover:bg-transparent">
                <TableCell
                  colSpan={columns.length}
                  className="py-6 text-center text-gray-500"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {showPagination && pagination && (
        <div className="flex flex-col gap-3 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Показано {from}–{to} з {pagination.total}
          </span>
          <Pagination className="w-auto mx-0 justify-center overflow-x-auto sm:justify-end">
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  href={pagination.pageHref(pagination.page - 1)}
                  text="Попередня"
                  aria-disabled={pagination.page <= 1}
                  className={
                    pagination.page <= 1 ? "pointer-events-none opacity-50" : ""
                  }
                />
              </PaginationItem>

              {pageItems?.map((item, idx) =>
                item === "ellipsis" ? (
                  <PaginationItem key={`e-${idx}`}>
                    <PaginationEllipsis />
                  </PaginationItem>
                ) : (
                  <PaginationItem key={item}>
                    <PaginationLink
                      href={pagination.pageHref(item)}
                      isActive={item === pagination.page}
                    >
                      {item}
                    </PaginationLink>
                  </PaginationItem>
                )
              )}

              <PaginationItem>
                <PaginationNext
                  href={pagination.pageHref(pagination.page + 1)}
                  text="Наступна"
                  aria-disabled={pagination.page >= pagination.totalPages}
                  className={
                    pagination.page >= pagination.totalPages
                      ? "pointer-events-none opacity-50"
                      : ""
                  }
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      )}
    </div>
  )
}
