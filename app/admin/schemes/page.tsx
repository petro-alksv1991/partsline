'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import {
  deleteSchemeCar,
  getSchemeCars,
  type SchemeCarListItem,
  type SchemeCarsData,
} from '@/actions/admin/scheme-car.action'
import { ConfirmDialog } from '@/components/admin/ConfirmDialog'
import { AddCarButton, AddCarForm } from '@/components/admin/schemes/AddCarButton'
import { SchemeCarsTable } from '@/components/admin/schemes/SchemeCarsTable'
import type { DataTablePagination } from '@/components/common/DataTable'
import { useModal } from '@/context/ModalContext'
import { handleAdminActionResult } from '@/utils/admin/admin-action.client'
import { Status } from '@/utils/common/status-action.utils'

function parseExpandedIds(value: string | null): number[] {
  if (!value) return []
  const ids: number[] = []
  for (const part of value.split(',')) {
    const id = Number(part)
    if (Number.isInteger(id) && id > 0 && !ids.includes(id)) ids.push(id)
  }
  return ids
}

function schemesHref(page: number, expandedIds: number[]) {
  const params = new URLSearchParams()
  if (page > 1) params.set('page', String(page))
  if (expandedIds.length > 0) params.set('expanded', expandedIds.join(','))
  const qs = params.toString()
  return qs ? `/admin/schemes?${qs}` : '/admin/schemes'
}

export default function SchemesPage() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { openModal } = useModal()
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)

  const [data, setData] = useState<SchemeCarsData | null>(null)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [expandedIds, setExpandedIds] = useState(() => parseExpandedIds(searchParams.get('expanded')))
  const expandedRef = useRef(expandedIds)

  useEffect(() => {
    const fromUrl = parseExpandedIds(new URLSearchParams(window.location.search).get('expanded'))
    expandedRef.current = fromUrl
    setExpandedIds(fromUrl)
  }, [])

  const loadData = useCallback(() => {
    getSchemeCars(page).then(setData)
  }, [page])

  useEffect(() => {
    loadData()
  }, [loadData])

  function openEdit(car: SchemeCarListItem) {
    openModal(<AddCarForm key={car.id} car={car} onSaved={loadData} />, {
      title: 'Редагувати авто',
      className: 'sm:max-w-lg',
    })
  }

  async function confirmDelete() {
    if (deleteId == null) return
    setDeleting(true)
    const result = await deleteSchemeCar(deleteId)
    setDeleting(false)
    if (await handleAdminActionResult(result)) return
    if (result.status === Status.ERROR) {
      toast.error(result.message)
      return
    }
    toast.success(result.message)
    setDeleteId(null)
    const nextExpanded = expandedRef.current.filter((id) => id !== deleteId)
    expandedRef.current = nextExpanded
    setExpandedIds(nextExpanded)
    if ((data?.cars.length ?? 0) <= 1 && page > 1) {
      router.push(schemesHref(page - 1, nextExpanded))
      return
    }
    replaceExpanded(nextExpanded)
    loadData()
  }

  function replaceExpanded(next: number[]) {
    const params = new URLSearchParams(window.location.search)
    if (next.length > 0) params.set('expanded', next.join(','))
    else params.delete('expanded')
    const qs = params.toString()
    window.history.replaceState(window.history.state, '', qs ? `${pathname}?${qs}` : pathname)
  }

  function toggleExpanded(id: number, open: boolean) {
    const prev = expandedRef.current
    const next = open
      ? prev.includes(id)
        ? prev
        : [...prev, id]
      : prev.filter((item) => item !== id)
    expandedRef.current = next
    setExpandedIds(next)
    replaceExpanded(next)
  }

  const pagination: DataTablePagination | undefined = data
    ? {
        page,
        totalPages: data.totalPages,
        total: data.total,
        pageSize: data.pageSize,
        pageHref: (nextPage) => schemesHref(nextPage, expandedIds),
      }
    : undefined

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Схеми</h1>
        <AddCarButton onSaved={loadData} />
      </div>

      <SchemeCarsTable
        cars={data?.cars ?? []}
        emptyMessage={data ? 'Поки немає авто' : 'Завантаження…'}
        pagination={pagination}
        deleting={deleting}
        expandedIds={expandedIds}
        onExpandedChange={toggleExpanded}
        onEdit={openEdit}
        onDelete={setDeleteId}
        onSchemeDeleted={loadData}
      />

      <ConfirmDialog
        open={deleteId != null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteId(null)
        }}
        title="Видалити авто?"
        description="Запис авто та всі його схеми буде видалено."
        confirmLabel="Видалити"
        pending={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
