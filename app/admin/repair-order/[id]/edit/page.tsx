import { notFound, redirect } from 'next/navigation';
import RepairOrderForm from '@/components/repair-order/RepairOrderForm';
import { getRepairOrderById } from '@/actions/admin/repair-order.actions';
import PageEditLayout from '@/components/common/layout/PageEditLayout';

interface Props {
  params: Promise<{ id: string }>;
}

export default async function RepairOrderEditPage({ params }: Props) {
  const { id } = await params;
  const order = await getRepairOrderById(Number(id));

  if (!order) {
    notFound();
  }

  return (
    <PageEditLayout
      title={`Редагування кошторису ${order.id}`}
      linkText="← До списку кошторисів"
      backLink="/admin/repair-order"
    >
      <RepairOrderForm order={order} />
    </PageEditLayout>
  );
}
