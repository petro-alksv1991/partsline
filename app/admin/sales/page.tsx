'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ProductSale } from '@prisma/client';
import {
  DataTable,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/common/DataTable';
import {
  getProductSales,
  deleteProductSaleById,
} from '@/actions/admin/product-sale.action';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { ProductSalesData } from '@/types/product-sale.type';
import PageLayout from '@/components/common/layout/PageLayout';
import { Button } from '@/components/ui/button';

export default function SalesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const [data, setData] = useState<ProductSalesData | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadData = () => getProductSales(page).then(setData);

  useEffect(() => {
    loadData();
  }, [page]);

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    const result = await deleteProductSaleById(id);
    setDeletingId(null);
    if (await handleAdminActionResult(result)) return;
    loadData();
  };

  const columns: DataTableColumn<ProductSale>[] = [
    {
      header: 'ID',
      headerClassName: 'w-20',
      cell: (sale) => <span className="text-muted-foreground">{sale.id}</span>,
    },
    {
      header: 'Дата створення',
      cell: (sale) =>
        (() => {
          const d = new Date(sale.createdAt);
          const dd = String(d.getDate()).padStart(2, '0');
          const MM = String(d.getMonth() + 1).padStart(2, '0');
          const YYYY = d.getFullYear();
          const hh = String(d.getHours()).padStart(2, '0');
          const mm = String(d.getMinutes()).padStart(2, '0');
          return `${dd}-${MM}-${YYYY} ${hh}:${mm}`;
        })(),
    },
    {
      header: '',
      headerClassName: 'w-48',
      cell: (sale) => (
        <div className="flex items-center gap-2 justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push(`/admin/sales/${sale.id}`)}
          >
            Редагувати
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={deletingId === sale.id}
            onClick={() => handleDelete(sale.id)}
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
        pageHref: (p) => `/admin/sales${p > 1 ? `?page=${p}` : ''}`,
      }
    : undefined;

  return (
    <PageLayout
      title="Продажі"
      showSearch={false}
      onCreate={() => router.push('/admin/sales/new')}
      buttonText="Додати продаж"
    >
      <DataTable
        columns={columns}
        data={data?.sales ?? []}
        emptyMessage="Поки немає продажів"
        pagination={pagination}
        getRowKey={(sale) => sale.id}
      />
    </PageLayout>
  );
}
