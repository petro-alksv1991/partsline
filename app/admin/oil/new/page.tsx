import { notFound } from 'next/navigation';
import OilForm from '@/components/admin/oil/OilForm';
import { getCarById } from '@/actions/admin/oil.action';
import PageEditLayout from '@/components/common/layout/PageEditLayout';

export default async function NewOilPage(props: {
  searchParams: Promise<{ carId?: string }>;
}) {
  const searchParams = await props.searchParams;
  const rawCarId = searchParams.carId;
  const carId = rawCarId != null ? Number(rawCarId) : NaN;
  const car =
    rawCarId != null
      ? Number.isFinite(carId)
        ? await getCarById(carId)
        : null
      : undefined;

  if (rawCarId != null && !car) notFound();

  return (
    <PageEditLayout
      title="Новий запис кількості оливи"
      linkText="← До списку"
      backLink="/admin/oil"
    >
      <OilForm car={car ?? undefined} />
    </PageEditLayout>
  );
}
