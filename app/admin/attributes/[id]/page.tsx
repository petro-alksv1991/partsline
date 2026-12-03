import { notFound } from 'next/navigation';
import { getAttributeDetail } from '@/actions/admin/attribute.action';
import AttributeTermsEditor from '@/components/admin/attributes/AttributeTermsEditor';

export default async function AttributeTermsPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const attribute = await getAttributeDetail(id);
  if (!attribute) notFound();

  return <AttributeTermsEditor attribute={attribute} />;
}
