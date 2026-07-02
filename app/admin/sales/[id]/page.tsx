import { notFound } from 'next/navigation';
import PageEditLayout from '@/components/common/layout/PageEditLayout';
import ProductSaleForm from '@/components/product-sale/ProductSaleForm';
import { getProductSaleById } from '@/actions/admin/product-sale.action';

type Props = {
  params: Promise<{ id: string }>;
};

export default async function SaleEditPage({ params }: Props) {
  const { id } = await params;
  const saleId = parseInt(id, 10);

  if (isNaN(saleId)) notFound();

  const sale = await getProductSaleById(saleId);

  if (!sale) notFound();

  return (
    <PageEditLayout
      title={`Продаж #${sale.id}`}
      linkText="← До списку продажів"
      backLink="/admin/sales"
    >
      <ProductSaleForm sale={sale} />
    </PageEditLayout>
  );
}
