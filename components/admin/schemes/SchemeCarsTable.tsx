'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import type { SchemeCarListItem } from '@/actions/admin/scheme-car.action'
import { DeleteAction, EditAction, RowActions } from '@/components/admin/RowActions'
import { SchemeDeleteButton } from '@/components/admin/schemes/SchemeDeleteButton'
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button, buttonVariants } from '@/components/ui/button'
import { Collapsible, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import type { DataTablePagination } from '@/components/common/DataTable'

const COLUMN_COUNT = 7

type SchemeCarsTableProps = {
  cars: SchemeCarListItem[]
  emptyMessage: string
  pagination?: DataTablePagination
  deleting: boolean
  expandedIds: number[]
  onExpandedChange: (id: number, open: boolean) => void
  onEdit: (car: SchemeCarListItem) => void
  onDelete: (id: number) => void
  onSchemeDeleted: () => void
}

export function SchemeCarsTable({
  cars,
  emptyMessage,
  pagination,
  deleting,
  expandedIds,
  onExpandedChange,
  onEdit,
  onDelete,
  onSchemeDeleted,
}: SchemeCarsTableProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border bg-white">
        <Table className="min-w-[960px] table-fixed">
          <colgroup>
            <col className="w-10" />
            <col className="w-16" />
            <col className="w-36" />
            <col />
            <col className="w-24" />
            <col className="w-40" />
            <col className="w-96" />
          </colgroup>
          <TableHeader>
            <TableRow className="border-t-0">
              <TableHead />
              <TableHead>#</TableHead>
              <TableHead>Марка</TableHead>
              <TableHead>Модель</TableHead>
              <TableHead>Рік</TableHead>
              <TableHead>Код двигуна</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          {cars.length === 0 ? (
            <TableBody>
              <TableRow className="border-t-0 hover:bg-transparent">
                <TableCell colSpan={COLUMN_COUNT} className="py-6 text-center text-gray-500">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            </TableBody>
          ) : (
            cars.map((car) => (
              <SchemeCarRow
                key={car.id}
                car={car}
                open={expandedIds.includes(car.id)}
                deleting={deleting}
                onOpenChange={(open) => onExpandedChange(car.id, open)}
                onEdit={onEdit}
                onDelete={onDelete}
                onSchemeDeleted={onSchemeDeleted}
              />
            ))
          )}
        </Table>
      </div>
      {pagination && pagination.totalPages > 1 && <SchemeCarsPagination pagination={pagination} />}
    </div>
  )
}

function SchemeCarRow({
  car,
  open,
  deleting,
  onOpenChange,
  onEdit,
  onDelete,
  onSchemeDeleted,
}: {
  car: SchemeCarListItem
  open: boolean
  deleting: boolean
  onOpenChange: (open: boolean) => void
  onEdit: (car: SchemeCarListItem) => void
  onDelete: (id: number) => void
  onSchemeDeleted: () => void
}) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} render={<tbody />}>
      <TableRow
        className="cursor-pointer hover:bg-gray-50"
        onClick={() => onOpenChange(!open)}
      >
        <TableCell>
          <CollapsibleTrigger
            aria-label={open ? 'Згорнути схеми' : 'Розгорнути схеми'}
            className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
            onClick={(event) => event.stopPropagation()}
          >
            <ChevronRight className={cn('transition-transform', open && 'rotate-90')} />
          </CollapsibleTrigger>
        </TableCell>
        <TableCell>
          <span className="text-gray-500">{car.id}</span>
        </TableCell>
        <TableCell>
          <span className="block truncate font-medium">{car.brand}</span>
        </TableCell>
        <TableCell>
          <span className="block truncate">{car.model}</span>
        </TableCell>
        <TableCell>{car.year}</TableCell>
        <TableCell>
          <span className="block truncate">{car.engineCode}</span>
        </TableCell>
        <TableCell>
          <RowActions onClick={(event) => event.stopPropagation()}>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href={`/admin/schemes/new?carId=${car.id}`} />}
            >
              Додати схему
            </Button>
            <EditAction onClick={() => onEdit(car)} />
            <DeleteAction onClick={() => onDelete(car.id)} disabled={deleting} />
          </RowActions>
        </TableCell>
      </TableRow>
      {open && <SchemeRows schemes={car.schemes} onDeleted={onSchemeDeleted} />}
    </Collapsible>
  )
}

function SchemeRows({
  schemes,
  onDeleted,
}: {
  schemes: SchemeCarListItem['schemes']
  onDeleted: () => void
}) {
  return (
    <>
      <TableRow className="bg-gray-50 hover:bg-gray-50">
        <TableHead className="bg-gray-50" />
        <TableHead className="bg-gray-50">#</TableHead>
        <TableHead className="bg-gray-50">Зображення</TableHead>
        <TableHead className="bg-gray-50" colSpan={3}>
          Категорія
        </TableHead>
        <TableHead className="bg-gray-50" />
      </TableRow>
      {schemes.length === 0 ? (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={COLUMN_COUNT} className="py-3 text-center text-gray-500">
            Схем поки немає
          </TableCell>
        </TableRow>
      ) : (
        schemes.map((scheme) => (
          <TableRow key={scheme.id} className="hover:bg-gray-50">
            <TableCell />
            <TableCell>
              <span className="text-gray-500">{scheme.id}</span>
            </TableCell>
            <TableCell>
              <img
                src={scheme.imageUrl}
                alt={`Схема ${scheme.id}`}
                className="h-14 w-24 rounded border bg-white object-contain"
              />
            </TableCell>
            <TableCell colSpan={3} className="whitespace-normal">
              {scheme.category ? (
                <span className="text-gray-800">
                  {scheme.category.parentName ? `${scheme.category.parentName} / ` : ''}
                  {scheme.category.name}
                </span>
              ) : (
                <span className="text-gray-400">Без категорії</span>
              )}
            </TableCell>
            <TableCell>
              <RowActions>
                <EditAction href={`/admin/schemes/${scheme.id}`} />
                <SchemeDeleteButton id={scheme.id} onDeleted={onDeleted} />
              </RowActions>
            </TableCell>
          </TableRow>
        ))
      )}
    </>
  )
}

function SchemeCarsPagination({ pagination }: { pagination: DataTablePagination }) {
  const from = pagination.total > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0
  const to = Math.min(pagination.page * pagination.pageSize, pagination.total)
  const pageItems = Array.from({ length: pagination.totalPages }, (_, i) => i + 1)
    .filter((p) => p === 1 || p === pagination.totalPages || Math.abs(p - pagination.page) <= 1)
    .reduce<(number | 'ellipsis')[]>((acc, p, idx, arr) => {
      if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('ellipsis')
      acc.push(p)
      return acc
    }, [])

  return (
    <div className="flex flex-col gap-3 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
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
              className={pagination.page <= 1 ? 'pointer-events-none opacity-50' : ''}
            />
          </PaginationItem>
          {pageItems.map((item, idx) =>
            item === 'ellipsis' ? (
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
              className={pagination.page >= pagination.totalPages ? 'pointer-events-none opacity-50' : ''}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  )
}
