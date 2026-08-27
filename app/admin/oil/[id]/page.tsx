import { notFound } from 'next/navigation';
import OilForm from '@/components/admin/oil/OilForm';
import { getFluidSpecById } from '@/actions/admin/oil.action';
import PageEditLayout from '@/components/common/layout/PageEditLayout';

export default async function EditOilPage(props: {
  params: Promise<{ id: string }>;
}) {
  const params = await props.params;
  const id = Number(params.id);

  if (!Number.isFinite(id)) notFound();

  const fluidSpec = await getFluidSpecById(id);

  if (!fluidSpec) notFound();

  return (
    <PageEditLayout
      title="Редагування кількості оливи"
      linkText="← До списку"
      backLink="/admin/oil"
    >
      <OilForm fluidSpec={fluidSpec} />
    </PageEditLayout>
  );
}
