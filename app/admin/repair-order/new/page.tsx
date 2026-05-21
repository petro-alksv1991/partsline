import { redirect } from 'next/navigation';
import RepairOrderForm from '@/components/repair-order/RepairOrderForm';
import PageEditLayout from '@/components/common/layout/PageEditLayout';

export default function RepairOrderNewPage() {
  return (
    <PageEditLayout
      title="Новий кошторис"
      linkText="← До списку кошторисів"
      backLink='/admin/repair-order'
    >
      <RepairOrderForm />
    </PageEditLayout>
  );
}
