import PageEditLayout from '@/components/common/layout/PageEditLayout';
import ProductSaleForm from '@/components/product-sale/ProductSaleForm';

export default function SaleNewPage() {
  return (
    <PageEditLayout
      title="Новий продаж"
      linkText="← До списку продажів"
      backLink="/admin/sales"
    >
      <ProductSaleForm />
    </PageEditLayout>
  );
}
