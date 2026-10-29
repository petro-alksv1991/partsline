'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import moment from 'moment';
import 'moment/locale/fr';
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
import { ProductSaleListItem, ProductSalesData } from '@/types/product-sale.type';
import { PriceUtils } from '@/utils/common/price.utils';
import PageLayout from '@/components/common/layout/PageLayout';
import { DeleteAction, EditAction, RowActions } from '@/components/admin/RowActions';
import { toBusinessTime } from '@/utils/common/business-time.utils';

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

  const columns: DataTableColumn<ProductSaleListItem>[] = [
    {
      header: '#',
      headerClassName: 'w-20',
      cell: (sale) => <span className="text-muted-foreground">{sale.id}</span>,
    },
    {
      header: 'Дата створення',
      cell: (sale) =>
        moment(toBusinessTime(sale.createdAt)).locale('fr').format('DD-MM-YYYY HH:mm'),
    },
    {
      header: 'Сума продажу',
      headerClassName: 'w-40',
      cellClassName: 'tabular-nums',
      cell: (sale) => PriceUtils.formatPrice(sale.totalAmount),
    },
    {
      header: '',
      headerClassName: 'w-48',
      cell: (sale) => (
        <RowActions>
          <EditAction href={`/admin/sales/${sale.id}`} />
          <DeleteAction
            onClick={() => handleDelete(sale.id)}
            disabled={deletingId === sale.id}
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
