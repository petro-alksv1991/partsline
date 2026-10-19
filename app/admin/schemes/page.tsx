'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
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

function pageHref(page: number) {
  return page > 1 ? `/admin/schemes?page=${page}` : '/admin/schemes'
}

export default function SchemesPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { openModal } = useModal()
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)

  const [data, setData] = useState<SchemeCarsData | null>(null)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState(false)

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
    if ((data?.cars.length ?? 0) <= 1 && page > 1) {
      router.push(pageHref(page - 1))
      return
    }
    loadData()
  }

  const pagination: DataTablePagination | undefined = data
    ? {
        page,
        totalPages: data.totalPages,
        total: data.total,
        pageSize: data.pageSize,
        pageHref,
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
