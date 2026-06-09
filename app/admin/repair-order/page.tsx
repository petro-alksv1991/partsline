'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { RepairOrder } from '@prisma/client';
import {
  DataTable,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/common/DataTable';
import { getRepairOrders, deleteRepairOrder } from '../../../actions/admin/repair-order.actions';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { OrdersData } from '@/types/repair-order.type';
import Link from 'next/link';
import PageLayout from '@/components/common/layout/PageLayout';

export default function RepairOrderPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const search = searchParams.get('search')?.trim() ?? '';

  const [data, setData] = useState<OrdersData | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadData = () => getRepairOrders(page, search).then(setData);

  useEffect(() => {
    loadData();
  }, [page, search]);

  const pushSearch = (value: string) => {
    const params = new URLSearchParams();
    if (value.trim()) params.set('search', value.trim());
    router.push(`/admin/repair-order${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    const result = await deleteRepairOrder(id);
    setDeletingId(null);
    if (await handleAdminActionResult(result)) return;
    loadData();
  };

  const columns: DataTableColumn<RepairOrder>[] = [
    {
      header: '#',
      headerClassName: 'w-12',
      cell: (o) => <span className="text-muted-foreground">{o.id}</span>,
    },
    {
      header: "Ім'я",
      cell: (o) => <span className="font-medium">{o.name}</span>,
    },
    {
      header: 'Телефон',
      cell: (o) => o.phone,
    },
    {
      header: 'Номер авто',
      cell: (o) => o.carNumber,
    },
    {
      header: 'Замовлено',
      headerClassName: 'w-28',
      cell: (o) => (
        <span
          className={
            o.isOrdered
              ? 'inline-flex rounded-md bg-blue-100 px-2 py-0.5 font-medium text-blue-700'
              : 'text-muted-foreground'
          }
        >
          {o.isOrdered ? 'Так' : '—'}
        </span>
      ),
    },
    {
      header: '',
      headerClassName: 'w-32',
      cell: (o) => (
        <div className="flex items-center gap-2 justify-end">
          <Link
            href={`/admin/repair-order/${o.id}`}
            className="rounded-md border px-2.5 py-1 text-sm hover:bg-gray-50"
          >
            Редагувати
          </Link>
          <button
            onClick={() => handleDelete(o.id)}
            disabled={deletingId === o.id}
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
          return `/admin/repair-order${qs ? `?${qs}` : ''}`;
        },
      }
    : undefined;

  return (
    <PageLayout
      title="Кошторис"
      showSearch={true}
      searchPlaceholder="Пошук за телефоном або номером авто"
      searchValue={search}
      onSearch={pushSearch}
      onCreate={() => router.push('/admin/repair-order/new')}
      buttonText="Створити кошторис"
    >
      <DataTable
        columns={columns}
        data={data?.orders ?? []}
        emptyMessage={search ? 'Нічого не знайдено' : 'Поки немає кошторисів'}
        pagination={pagination}
      />
    </PageLayout>
  );
}
