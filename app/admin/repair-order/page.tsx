'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { RepairOrder } from '@prisma/client';
import moment from 'moment';
import 'moment/locale/fr';
import {
  DataTable,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/common/DataTable';
import { getRepairOrders, deleteRepairOrder } from '../../../actions/admin/repair-order.actions';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { OrdersData } from '@/types/repair-order.type';
import PageLayout from '@/components/common/layout/PageLayout';
import { DeleteAction, EditAction, RowActions } from '@/components/admin/RowActions';
import { toBusinessTime } from '@/utils/common/business-time.utils';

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
      header: 'Дата створення',
      cell: (o) =>
        moment(toBusinessTime(o.createdAt)).locale('fr').format('DD-MM-YYYY HH:mm'),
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
      header: '',
      headerClassName: 'w-32',
      cell: (o) => (
        <RowActions>
          <EditAction href={`/admin/repair-order/${o.id}`} />
          <DeleteAction onClick={() => handleDelete(o.id)} disabled={deletingId === o.id} />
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
        rowClassName={(o) =>
          o.isOrdered
            ? 'bg-blue-50 [&>td]:border-y-2 [&>td]:border-blue-300 [&>td:first-child]:border-l-2 [&>td:last-child]:border-r-2'
            : undefined
        }
      />
    </PageLayout>
  );
}
