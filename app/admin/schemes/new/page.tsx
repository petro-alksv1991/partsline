import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAllCategories } from "@/actions/admin/categories.action";
import { getSchemeCarById } from "@/actions/admin/scheme-car.action";
import { SchemeEditor } from "@/components/admin/schemes/SchemeEditor";
import { formatSchemeCarLabel } from "@/validators/scheme-car.schema";

export default async function NewSchemePage(props: {
  searchParams: Promise<{ carId?: string; marker?: string }>;
}) {
  const searchParams = await props.searchParams;
  const carId = Number(searchParams.carId);
  if (!Number.isInteger(carId) || carId <= 0) redirect("/admin/schemes");

  const [car, categories] = await Promise.all([getSchemeCarById(carId), getAllCategories()]);
  if (!car) notFound();

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold">Нова схема</h1>
          <p className="text-sm text-muted-foreground">{formatSchemeCarLabel(car)}</p>
        </div>
        <Link
          href={`/admin/schemes?expanded=${car.id}`}
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку схем
        </Link>
      </div>
      <SchemeEditor
        schemeCarId={car.id}
        categories={categories}
        initialSelectedKey={searchParams.marker ?? null}
      />
    </div>
  );
}
