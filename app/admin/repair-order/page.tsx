'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { RepairOrder } from '@prisma/client';
import {
  DataTable,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/common/DataTable';
import { getRepairOrders, deleteRepairOrder } from '../../../actions/admin/repair-order.actions';
import { OrdersData } from '@/types/repair-order.type';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search } from 'lucide-react';

export default function RepairOrderPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const search = searchParams.get('search')?.trim() ?? '';

  const [inputValue, setInputValue] = useState(search);
  const [data, setData] = useState<OrdersData | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadData = () => getRepairOrders(page, search).then(setData);

  useEffect(() => {
    loadData();
  }, [page, search]);

  const pushSearch = (value: string) => {
    const params = new URLSearchParams();
    if (value.trim()) params.set('search', value.trim());
    router.push(`/admin/repair-order${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const handleSearchChange = (value: string) => {
    setInputValue(value);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    pushSearch(inputValue);
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    await deleteRepairOrder(id);
    setDeletingId(null);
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
      headerClassName: 'w-32',
      cell: (o) => (
        <div className="flex items-center gap-2 justify-end">
          <Link
            href={`/admin/repair-order/${o.id}/edit`}
            className="rounded-md border px-2.5 py-1 text-sm hover:bg-gray-50"
          >
            Редагувати
          </Link>
          <button
            onClick={() => handleDelete(o.id)}
            disabled={deletingId === o.id}
            className="rounded-md border border-red-200 px-2.5 py-1 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            {deletingId === o.id ? '...' : 'Видалити'}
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
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Кошторис</h1>
        <div className="flex items-center gap-3">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <Input
              placeholder="Пошук за телефоном або номером авто"
              value={inputValue}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="h-9 w-72 rounded-lg border bg-white border-gray-300 px-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
            />
            <Button
              type="submit"
              variant="outline"
              size="icon"
              aria-label="Шукати"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full  border border-gray-300 hover:bg-blue-50"
            >
              <Search className="h-4 w-4" />
            </Button>
          </form>
          <Link
            href="/admin/repair-order/new"
            className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
          >
            Створити кошторис
          </Link>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={data?.orders ?? []}
        emptyMessage={search ? 'Нічого не знайдено' : 'Поки немає кошторисів'}
        pagination={pagination}
      />
    </div>
  );
}
