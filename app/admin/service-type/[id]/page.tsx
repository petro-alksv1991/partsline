import { notFound } from 'next/navigation';
import ServiceTypeForm from '@/components/admin/service-type/ServiceTypeForm';
import { getServiceTypeById } from '@/actions/admin/service-type.action';
import PageEditLayout from '@/components/common/layout/PageEditLayout';

export default async function EditServiceTypePage(props: {
  params: Promise<{ id: string }>;
}) {
  const params = await props.params;
  const id = Number(params.id);

  if (!Number.isFinite(id)) notFound();

  const serviceType = await getServiceTypeById(id);

  if (!serviceType) notFound();

  return (
    <PageEditLayout
      title="Редагування типу послуги"
      linkText="← До списку типів послуг"
      backLink="/admin/service-type"
    >
      <ServiceTypeForm serviceType={serviceType} />
    </PageEditLayout>
  );
}
