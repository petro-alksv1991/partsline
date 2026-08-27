import OilForm from '@/components/admin/oil/OilForm';
import PageEditLayout from '@/components/common/layout/PageEditLayout';

export default function NewOilPage() {
  return (
    <PageEditLayout
      title="Новий запис кількості оливи"
      linkText="← До списку"
      backLink="/admin/oil"
    >
      <OilForm />
    </PageEditLayout>
  );
}
