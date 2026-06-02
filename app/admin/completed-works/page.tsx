'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { RepairOrder } from '@prisma/client';
import {
  DataTable,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/common/DataTable';
import {
  getCompletedRepairOrders,
  deleteRepairOrder,
  restoreRepairOrder,
} from '@/actions/admin/repair-order.actions';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { OrdersData } from '@/types/repair-order.type';
import PageLayout from '@/components/common/layout/PageLayout';
import { useCompletedWorkViewModal } from '@/components/completed-works/CompletedWorkViewDialog';
import { Button } from '@/components/ui/button';

export default function CompletedWorksPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const openViewModal = useCompletedWorkViewModal();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const search = searchParams.get('search')?.trim() ?? '';

  const [data, setData] = useState<OrdersData | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  const loadData = () => getCompletedRepairOrders(page, search).then(setData);

  useEffect(() => {
    loadData();
  }, [page, search]);

  const pushSearch = (value: string) => {
    const params = new URLSearchParams();
    if (value.trim()) params.set('search', value.trim());
    router.push(`/admin/completed-works${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    const result = await deleteRepairOrder(id);
    setDeletingId(null);
    if (await handleAdminActionResult(result)) return;
    loadData();
  };

  const handleRestore = async (id: number) => {
    setRestoringId(id);
    const result = await restoreRepairOrder(id);
    setRestoringId(null);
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
      header: '',
      headerClassName: 'w-64',
      cell: (o) => (
        <div className="flex items-center gap-2 justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openViewModal(o.id)}
          >
            Переглянути
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={restoringId === o.id}
            onClick={() => handleRestore(o.id)}
          >
            Відновити
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={deletingId === o.id}
            onClick={() => handleDelete(o.id)}
          >
            Видалити
          </Button>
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
          return `/admin/completed-works${qs ? `?${qs}` : ''}`;
        },
      }
    : undefined;

  return (
    <PageLayout
      title="Виконані роботи"
      showSearch={true}
      searchPlaceholder="Пошук за телефоном або номером авто"
      searchValue={search}
      onSearch={pushSearch}
      showCreateButton={false}
    >
      <DataTable
        columns={columns}
        data={data?.orders ?? []}
        emptyMessage={search ? 'Нічого не знайдено' : 'Поки немає виконаних робіт'}
        pagination={pagination}
      />
    </PageLayout>
  );
}
