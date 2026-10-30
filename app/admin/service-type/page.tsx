'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ServiceType } from '@prisma/client';
import { DeleteAction, EditAction, RowActions } from '@/components/admin/RowActions';
import {
  DataTable,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/common/DataTable';
import PageLayout from '@/components/common/layout/PageLayout';
import {
  deleteServiceType,
  getServiceTypes,
  type ServiceTypesData,
} from '@/actions/admin/service-type.action';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';

export default function ServiceTypePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const search = searchParams.get('search')?.trim() ?? '';

  const [data, setData] = useState<ServiceTypesData | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadData = () => getServiceTypes(page, search).then(setData);

  useEffect(() => {
    loadData();
  }, [page, search]);

  const pushSearch = (value: string) => {
    const params = new URLSearchParams();
    if (value.trim()) params.set('search', value.trim());
    router.push(`/admin/service-type${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    const result = await deleteServiceType(id);
    setDeletingId(null);
    if (await handleAdminActionResult(result)) return;
    loadData();
  };

  const columns: DataTableColumn<ServiceType>[] = [
    {
      header: '#',
      headerClassName: 'w-12',
      cell: (item) => <span className="text-muted-foreground">{item.id}</span>,
    },
    {
      header: 'Зображення',
      headerClassName: 'w-16',
      cell: (item) =>
        item.fileUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.fileUrl}
            alt={item.name}
            width={32}
            height={32}
            className="size-8 rounded object-cover"
          />
        ) : (
          <span className="inline-block size-8 rounded bg-muted" />
        ),
    },
    {
      header: 'Назва',
      cell: (item) => <span className="font-medium">{item.name}</span>,
    },
    {
      header: 'Сортування',
      headerClassName: 'w-28 text-center',
      cell: (item) => <span className="block text-center">{item.sort}</span>,
    },
    {
      header: '',
      headerClassName: 'w-32',
      cell: (item) => (
        <RowActions>
          <EditAction href={`/admin/service-type/${item.id}`} />
          <DeleteAction
            onClick={() => handleDelete(item.id)}
            disabled={deletingId === item.id}
          />
        </RowActions>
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
          return `/admin/service-type${qs ? `?${qs}` : ''}`;
        },
      }
    : undefined;

  return (
    <PageLayout
      title="Типи послуг"
      showSearch={true}
      searchPlaceholder="Пошук за назвою"
      searchValue={search}
      onSearch={pushSearch}
      onCreate={() => router.push('/admin/service-type/new')}
      buttonText="Додати послугу"
    >
      <DataTable
        columns={columns}
        data={data?.items ?? []}
        emptyMessage={search ? 'Нічого не знайдено' : 'Поки немає типів послуг'}
        pagination={pagination}
        getRowKey={(item) => item.id}
      />
    </PageLayout>
  );
}
