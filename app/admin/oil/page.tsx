'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  DataTable,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/common/DataTable';
import PageLayout from '@/components/common/layout/PageLayout';
import {
  deleteFluidSpec,
  getFluidSpecs,
  type FluidSpecWithCar,
  type FluidSpecsData,
} from '@/actions/admin/oil.action';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';

function formatRange(from?: string | null, to?: string | null) {
  if (!from && !to) return '—';
  if (from && to) return `${from} - ${to}`;
  return from ?? to ?? '—';
}

function formatViscosities(values: string[]) {
  if (!values.length) return '—';
  return values.join(' - ');
}

export default function OilPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const search = searchParams.get('search')?.trim() ?? '';

  const [data, setData] = useState<FluidSpecsData | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadData = () => getFluidSpecs(page, search).then(setData);

  useEffect(() => {
    loadData();
  }, [page, search]);

  const pushSearch = (value: string) => {
    const params = new URLSearchParams();
    if (value.trim()) params.set('search', value.trim());
    router.push(`/admin/oil${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    const result = await deleteFluidSpec(id);
    setDeletingId(null);
    if (await handleAdminActionResult(result)) return;
    if (result.status === Status.ERROR) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message);
    loadData();
  };

  const columns: DataTableColumn<FluidSpecWithCar>[] = [
    {
      header: 'Марка',
      cell: (item) => <span className="font-medium">{item.car.brand}</span>,
    },
    {
      header: 'Модель',
      cell: (item) => item.car.model,
    },
    {
      header: 'Код двигуна',
      cell: (item) => item.car.engineCode ?? '—',
    },
    {
      header: 'Кузов',
      cell: (item) => item.car.generation ?? '—',
    },
    {
      header: 'Рік',
      cell: (item) => formatRange(item.car.yearFrom, item.car.yearTo),
    },
    {
      header: 'Літри',
      cell: (item) => formatRange(item.volumeFrom, item.volumeTo),
    },
    {
      header: 'Вʼязкість',
      cell: (item) => formatViscosities(item.viscosities),
    },
    {
      header: '',
      headerClassName: 'w-48',
      cell: (item) => (
        <div className="flex items-center justify-end gap-2">
          <Link
            href={`/admin/oil/${item.id}`}
            className="rounded-md border px-2.5 py-1 text-sm hover:bg-gray-50"
          >
            Редагувати
          </Link>
          <button
            type="button"
            onClick={() => handleDelete(item.id)}
            disabled={deletingId === item.id}
            className="rounded-md border border-red-200 px-2.5 py-1 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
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
          return `/admin/oil${qs ? `?${qs}` : ''}`;
        },
      }
    : undefined;

  return (
    <PageLayout
      title="Кількість оливи"
      showSearch={true}
      searchPlaceholder="Марка, модель або код двигуна"
      searchValue={search}
      onSearch={pushSearch}
      onCreate={() => router.push('/admin/oil/new')}
      buttonText="Додати запис"
    >
      <DataTable
        columns={columns}
        data={data?.items ?? []}
        emptyMessage={search ? 'Нічого не знайдено' : 'Поки немає записів про оливу'}
        pagination={pagination}
        getRowKey={(item) => item.id}
      />
    </PageLayout>
  );
}
