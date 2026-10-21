import Link from "next/link";
import { notFound } from "next/navigation";
import { getAllCategories } from "@/actions/admin/categories.action";
import { getSchemeById } from "@/actions/admin/scheme.action";
import { SchemeEditor } from "@/components/admin/schemes/SchemeEditor";
import type { EditorScheme } from "@/components/admin/schemes/types";
import { formatSchemeCarLabel, formatSchemeCarYear } from "@/validators/scheme-car.schema";

export default async function EditSchemePage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ marker?: string }>;
}) {
  const [params, searchParams] = await Promise.all([props.params, props.searchParams]);
  const id = Number(params.id);
  const [scheme, categories] = await Promise.all([
    Number.isInteger(id) ? getSchemeById(id) : null,
    getAllCategories(),
  ]);

  if (!scheme) return notFound();

  const editorScheme: EditorScheme = {
    id: scheme.id,
    imageUrl: scheme.imageUrl,
    categoryId: scheme.categoryId,
    markers: scheme.markers.map((m) => ({
      key: `db-${m.id}`,
      labelX: m.labelX,
      labelY: m.labelY,
      pointX: m.pointX,
      pointY: m.pointY,
      side: m.side,
      crossCodes: m.crossCodes.length > 0 ? m.crossCodes.map((code) => code.crossCode) : [''],
    })),
  };

  const carLabel = formatSchemeCarLabel({
    brand: scheme.schemeCar.brand,
    model: scheme.schemeCar.model,
    year: formatSchemeCarYear(scheme.schemeCar.year),
    engineCode: scheme.schemeCar.engineCode,
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold">Редагування схеми</h1>
          <p className="text-sm text-muted-foreground">{carLabel}</p>
        </div>
        <Link
          href={`/admin/schemes?expanded=${scheme.schemeCarId}`}
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку схем
        </Link>
      </div>
      <SchemeEditor
        key={scheme.id}
        scheme={editorScheme}
        schemeCarId={scheme.schemeCarId}
        categories={categories}
        initialSelectedKey={searchParams.marker ?? null}
      />
    </div>
  );
}
