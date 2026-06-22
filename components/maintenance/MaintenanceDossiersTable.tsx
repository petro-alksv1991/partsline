"use client"

import { useEffect, useState, type MouseEvent } from "react"
import { useRouter } from "next/navigation"
import { ChevronRight } from "lucide-react"
import type { DossierWithMaintenances } from "@/types/dossier.type"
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
import {
  Collapsible,
  CollapsibleContent,
} from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { DateTimeUtils } from "@/utils/common/date-time.utils"
import type { DataTablePagination } from "@/components/common/DataTable"

type MaintenanceDossiersTableProps = {
  data: DossierWithMaintenances[]
  emptyMessage?: string
  pagination?: DataTablePagination
  highlightedId?: number | null
  deletingId?: number | null
  deletingMaintenanceId?: number | null
  onEdit: (dossier: DossierWithMaintenances) => void
  onDelete: (id: number) => void
  onDeleteMaintenance: (id: number) => void
}

function formatMileage(mileage: number) {
  return `${mileage.toLocaleString("uk-UA")} км`
}

function stopRowClick(e: MouseEvent) {
  e.stopPropagation()
}

export function MaintenanceDossiersTable({
  data,
  emptyMessage = "Немає даних",
  pagination,
  highlightedId,
  deletingId,
  deletingMaintenanceId,
  onEdit,
  onDelete,
  onDeleteMaintenance,
}: MaintenanceDossiersTableProps) {
  const router = useRouter()
  const [expandedIds, setExpandedIds] = useState<Set<number>>(
    highlightedId != null ? new Set([highlightedId]) : new Set(),
  )

  useEffect(() => {
    if (highlightedId != null) {
      setExpandedIds((prev) => {
        if (prev.has(highlightedId)) return prev
        const next = new Set(prev)
        next.add(highlightedId)
        return next
      })
    }
  }, [highlightedId])

  const sortedData =
    highlightedId != null
      ? [...data].sort((a, b) => {
          if (a.id === highlightedId) return -1
          if (b.id === highlightedId) return 1
          return 0
        })
      : data

  const toggleExpanded = (id: number, open: boolean) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })
  }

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
              <TableHead className="w-10" />
              <TableHead>Марка машини</TableHead>
              <TableHead>Номер машини</TableHead>
              <TableHead>Номер телефона</TableHead>
              <TableHead>VIN код</TableHead>
              <TableHead className="w-72" />
            </TableRow>
          </TableHeader>

          {data.length === 0 ? (
            <TableBody>
              <TableRow className="border-t-0 hover:bg-transparent">
                <TableCell
                  colSpan={6}
                  className="py-6 text-center text-muted-foreground"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            </TableBody>
          ) : (
            sortedData.map((dossier) => {
              const isExpanded = expandedIds.has(dossier.id)
              const maintenanceCount = dossier.maintenances.length

              return (
                <TableBody key={dossier.id}>
                  <TableRow className={isExpanded ? "bg-muted/30" : undefined}>
                    <TableCell className="w-10">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-expanded={isExpanded}
                        aria-label={isExpanded ? "Згорнути ТО" : "Розгорнути ТО"}
                        onClick={() => toggleExpanded(dossier.id, !isExpanded)}
                      >
                        <ChevronRight
                          className={cn(
                            "transition-transform",
                            isExpanded && "rotate-90"
                          )}
                        />
                      </Button>
                    </TableCell>
                    <TableCell>
                      <span className="font-medium">
                        {dossier.carBrand || "—"}
                      </span>
                    </TableCell>
                    <TableCell>{dossier.carNumber}</TableCell>
                    <TableCell>{dossier.phone}</TableCell>
                    <TableCell>{dossier.vin ?? "—"}</TableCell>
                    <TableCell>
                      <div
                        className="flex flex-nowrap items-center justify-end gap-2"
                        onClick={stopRowClick}
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            router.push(
                              `/admin/maintenance/${dossier.id}/maintenance-work`,
                            )
                          }
                        >
                          Додати ТО
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onEdit(dossier)}
                        >
                          Редагувати
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={deletingId === dossier.id}
                          onClick={() => onDelete(dossier.id)}
                        >
                          Видалити
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>

                  {isExpanded && (
                    <TableRow className="hover:bg-transparent border-t-0">
                      <TableCell colSpan={6} className="p-0">
                        <Collapsible open>
                          <CollapsibleContent>
                            <div className="border-t bg-muted/20 px-3 py-3">
                              {maintenanceCount === 0 ? (
                                <p className="text-sm text-muted-foreground">
                                  ТО поки немає
                                </p>
                              ) : (
                                <Table>
                                  <TableHeader>
                                    <TableRow className="border-t-0 bg-transparent">
                                      <TableHead>Дата, час</TableHead>
                                      <TableHead>
                                        Пробіг
                                      </TableHead>
                                      <TableHead className="w-48" />
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {dossier.maintenances.map((maintenance) => (
                                      <TableRow
                                        key={maintenance.id}
                                        className="border-t bg-white"
                                      >
                                        <TableCell>
                                          {DateTimeUtils.formatDate(
                                            maintenance.performedAt
                                          )}
                                        </TableCell>
                                        <TableCell>
                                          {formatMileage(maintenance.mileage)}
                                        </TableCell>
                                        <TableCell>
                                          <div
                                            className="flex flex-nowrap items-center justify-end gap-2"
                                            onClick={stopRowClick}
                                          >
                                            <Button
                                              type="button"
                                              variant="outline"
                                              size="sm"
                                              onClick={() =>
                                                router.push(
                                                  `/admin/maintenance/${dossier.id}/maintenance-work/${maintenance.id}`,
                                                )
                                              }
                                            >
                                              Редагувати
                                            </Button>
                                            <Button
                                              type="button"
                                              variant="destructive"
                                              size="sm"
                                              disabled={
                                                deletingMaintenanceId ===
                                                maintenance.id
                                              }
                                              onClick={() =>
                                                onDeleteMaintenance(
                                                  maintenance.id,
                                                )
                                              }
                                            >
                                              Видалити
                                            </Button>
                                          </div>
                                        </TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              )}
                            </div>
                          </CollapsibleContent>
                        </Collapsible>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              )
            })
          )}
        </Table>
      </div>

      {showPagination && pagination && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Показано {from}–{to} з {pagination.total}
          </span>
          <Pagination className="mx-0 w-auto justify-end">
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
