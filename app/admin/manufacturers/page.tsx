'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  deleteManufacturer,
  getManufacturersPage,
  type ManufacturersPageData,
} from '@/actions/admin/manufacturer.action';
import {
  useManufacturerCreateModal,
  useManufacturerEditModal,
} from '@/components/admin/manufacturers/ManufacturerFormDialog';
import ManufacturersTable from '@/components/admin/manufacturers/ManufacturersTable';
import type { DataTablePagination } from '@/components/common/DataTable';
import PageLayout from '@/components/common/layout/PageLayout';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';

export default function ManufacturersPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const search = searchParams.get('search')?.trim() ?? '';

  const [data, setData] = useState<ManufacturersPageData | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadData = () => getManufacturersPage(page, search).then(setData);
  const openCreate = useManufacturerCreateModal(loadData);
  const openEdit = useManufacturerEditModal(loadData);

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    const result = await deleteManufacturer(id);
    setDeletingId(null);
    if (await handleAdminActionResult(result)) return;
    if (result?.status === Status.ERROR) {
      toast.error(result.message);
      return;
    }
    toast.success(result?.message ?? 'Виробника видалено');
    loadData();
  };

  useEffect(() => {
    loadData();
  }, [page, search]);

  const pushSearch = (value: string) => {
    const params = new URLSearchParams();
    if (value.trim()) params.set('search', value.trim());
    const qs = params.toString();
    router.push(`/admin/manufacturers${qs ? `?${qs}` : ''}`);
  };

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
          return `/admin/manufacturers${qs ? `?${qs}` : ''}`;
        },
      }
    : undefined;

  return (
    <PageLayout
      title="Виробники"
      searchPlaceholder="Назва виробника"
      searchValue={search}
      onSearch={pushSearch}
      onCreate={openCreate}
      buttonText="Додати запис"
    >
      {data?.error ? (
        <p className="rounded-md border bg-white px-3 py-6 text-center text-sm text-gray-500">
          {data.error}
        </p>
      ) : data ? (
        <ManufacturersTable
          items={data.items}
          emptyMessage={search ? 'Нічого не знайдено' : 'Поки немає виробників'}
          pagination={pagination}
          deletingId={deletingId}
          onEdit={openEdit}
          onDelete={handleDelete}
        />
      ) : null}
    </PageLayout>
  );
}
