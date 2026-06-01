'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { Dossier } from '@prisma/client';
import {
  DataTable,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/common/DataTable';
import { deleteDossier, getDossiers } from '@/actions/admin/dossier.action';
import type { DossiersData } from '@/types/dossier.type';
import PageLayout from '@/components/common/layout/PageLayout';
import { useDossierViewModal } from '@/components/maintenance/DossierViewDialog';
import {
  useDossierCreateModal,
  useDossierEditModal,
} from '@/components/maintenance/DossierFormDialog';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';

export default function MaintenancePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const openDossier = useDossierViewModal();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const search = searchParams.get('search')?.trim() ?? '';

  const [data, setData] = useState<DossiersData | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadData = () => getDossiers(page, search).then(setData);
  const openCreateDossier = useDossierCreateModal(loadData);
  const openEditDossier = useDossierEditModal(loadData);

  useEffect(() => {
    loadData();
  }, [page, search]);

  const pushSearch = (value: string) => {
    const params = new URLSearchParams();
    if (value.trim()) params.set('search', value.trim());
    router.push(`/admin/maintenance${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    const result = await deleteDossier(id);
    setDeletingId(null);
    if (await handleAdminActionResult(result)) return;
    loadData();
  };

  const stopRowClick = (e: MouseEvent) => e.stopPropagation();

  const columns: DataTableColumn<Dossier>[] = [
    {
      header: 'Марка машини',
      cell: (d) => <span className="font-medium">{d.carBrand || '—'}</span>,
    },
    {
      header: 'Номер машини',
      cell: (d) => d.carNumber,
    },
    {
      header: 'Номер телефона',
      cell: (d) => d.phone,
    },
    {
      header: 'Email',
      cell: (d) => d.email ?? '—',
    },
    {
      header: '',
      headerClassName: 'w-72',
      cell: (d) => (
        <div
          className="flex flex-nowrap items-center justify-end gap-2"
          onClick={stopRowClick}
        >
          <button
            type="button"
            onClick={() => openDossier(d)}
            className="shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-sm hover:bg-gray-50"
          >
            Додати ТО
          </button>
          <button
            type="button"
            onClick={() => openEditDossier(d)}
            className="shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-sm hover:bg-gray-50"
          >
            Редагувати
          </button>
          <button
            type="button"
            onClick={() => handleDelete(d.id)}
            disabled={deletingId === d.id}
            className="shrink-0 whitespace-nowrap rounded-md border border-red-200 px-2.5 py-1 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            Видалити
          </button>
        </div>
      ),
    },
  ];

  const pagination: DataTablePagination | undefined = data
    ? {
        page,
        totalPages: data.totalPages,
        total: data.total,
        pageSize: data.pageSize,
        pageHref: (p) => {
          const params = new URLSearchParams();
          if (p > 1) params.set('page', String(p));
          if (search) params.set('search', search);
          const qs = params.toString();
          return `/admin/maintenance${qs ? `?${qs}` : ''}`;
        },
      }
    : undefined;

  return (
    <PageLayout
      title="TO"
      showSearch
      searchPlaceholder="Пошук за маркою, номером або телефоном"
      searchValue={search}
      onSearch={pushSearch}
      onCreate={openCreateDossier}
      buttonText="Створити досьє"
    >
      <DataTable
        columns={columns}
        data={data?.dossiers ?? []}
        emptyMessage={search ? 'Нічого не знайдено' : 'Поки немає досьє'}
        pagination={pagination}
        getRowKey={(d) => d.id}
        onRowClick={(d) => openDossier(d)}
      />
    </PageLayout>
  );
}
