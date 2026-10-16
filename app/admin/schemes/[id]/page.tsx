import Link from "next/link";
import { notFound } from "next/navigation";
import { getSchemeById } from "@/actions/admin/scheme.action";
import { SchemeEditor } from "@/components/admin/schemes/SchemeEditor";
import type { EditorScheme } from "@/components/admin/schemes/types";

export default async function EditSchemePage(props: {
  params: Promise<{ id: string }>;
}) {
  const params = await props.params;
  const id = Number(params.id);
  const scheme = Number.isInteger(id) ? await getSchemeById(id) : null;

  if (!scheme) return notFound();

  const editorScheme: EditorScheme = {
    id: scheme.id,
    imageUrl: scheme.imageUrl,
    markers: scheme.markers.map((m) => ({
      key: `db-${m.id}`,
      labelX: m.labelX,
      labelY: m.labelY,
      pointX: m.pointX,
      pointY: m.pointY,
      crossCodes: m.crossCodes.map((link) => link.crossCode),
    })),
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Редагування схеми</h1>
        <Link
          href="/admin/schemes"
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку схем
        </Link>
      </div>
      <SchemeEditor key={scheme.id} scheme={editorScheme} />
    </div>
  );
}
