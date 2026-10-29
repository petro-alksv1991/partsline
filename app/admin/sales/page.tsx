'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  type DataTablePagination,
} from '@/components/common/DataTable';
import { getProductSales } from '@/actions/admin/product-sale.action';
import { ProductSalesData } from '@/types/product-sale.type';
import PageLayout from '@/components/common/layout/PageLayout';
import { SalesTable } from '@/components/product-sale/SalesTable';

export default function SalesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const [data, setData] = useState<ProductSalesData | null>(null);

  useEffect(() => {
    getProductSales(page).then(setData);
  }, [page]);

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
      <SalesTable
        sales={data?.sales ?? []}
        emptyMessage="Поки немає продажів"
        pagination={pagination}
      />
    </PageLayout>
  );
}
