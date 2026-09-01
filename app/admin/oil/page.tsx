'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { DeleteAction, EditAction, RowActions } from '@/components/admin/RowActions';
import {
  DataTable,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/common/DataTable';
import PageLayout from '@/components/common/layout/PageLayout';
import {
  deleteCar,
  deleteFluidSpec,
  getFluidSpecs,
  type FluidSpecsData,
  type OilListItem,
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
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const loadData = () => getFluidSpecs(page, search).then(setData);

  useEffect(() => {
    loadData();
  }, [page, search]);

  const pushSearch = (value: string) => {
    const params = new URLSearchParams();
    if (value.trim()) params.set('search', value.trim());
    router.push(`/admin/oil${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const handleDelete = async (
    key: string,
    action: () => ReturnType<typeof deleteFluidSpec>,
  ) => {
    setDeletingKey(key);
    const result = await action();
    setDeletingKey(null);
    if (await handleAdminActionResult(result)) return;
    if (result.status === Status.ERROR) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message);
    loadData();
  };

  const columns: DataTableColumn<OilListItem>[] = [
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
      cell: (item) =>
        formatRange(item.fluidSpec?.volumeFrom, item.fluidSpec?.volumeTo),
    },
    {
      header: 'Вʼязкість',
      cell: (item) => formatViscosities(item.fluidSpec?.viscosities ?? []),
    },
    {
      header: '',
      headerClassName: 'w-72',
      cell: (item) => {
        const spec = item.fluidSpec;
        if (!spec) {
          const key = `car-${item.car.id}`;
          return (
            <RowActions>
              <EditAction href={`/admin/oil/new?carId=${item.car.id}`}>
                Додати оливу
              </EditAction>
              <DeleteAction
                onClick={() => handleDelete(key, () => deleteCar(item.car.id))}
                disabled={deletingKey === key}
              />
            </RowActions>
          );
        }

        const key = `spec-${spec.id}`;
        return (
          <RowActions>
            <EditAction href={`/admin/oil/${spec.id}`} />
            <DeleteAction
              onClick={() => handleDelete(key, () => deleteFluidSpec(spec.id))}
              disabled={deletingKey === key}
            />
          </RowActions>
        );
      },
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
        emptyMessage={search ? 'Нічого не знайдено' : 'Поки немає автомобілів'}
        pagination={pagination}
        getRowKey={(item) =>
          item.fluidSpec ? item.fluidSpec.id : `car-${item.car.id}`
        }
        rowClassName={(item) => (item.fluidSpec ? undefined : 'bg-muted/40')}
      />
    </PageLayout>
  );
}
