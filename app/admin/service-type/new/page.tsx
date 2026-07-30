import ServiceTypeForm from '@/components/admin/service-type/ServiceTypeForm';
import PageEditLayout from '@/components/common/layout/PageEditLayout';

export default function ServiceTypeNewPage() {
  return (
    <PageEditLayout
      title="Нова послуга"
      linkText="← До списку типів послуг"
      backLink="/admin/service-type"
    >
      <ServiceTypeForm />
    </PageEditLayout>
  );
}
