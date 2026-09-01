// app/admin/categories/[id]/page.tsx
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { CategoryForm } from "../../../../components/admin/categories/CategoryForm";
import {
  getAllCategoriesExceptId,
  getCategoryById,
  updateCategory,
} from "@/actions/admin/categories.action";
import { Status } from "@/utils/common/status-action.utils";
import Link from "next/link";

export default async function EditCategoryPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const id = Number(params.id);
  const category = await getCategoryById(id);

  if (!category) return notFound();

  const allCats = await getAllCategoriesExceptId(id);

  async function save(formData: FormData) {
    "use server";
    const result = await updateCategory(formData, category.image, id);

    if (result?.status === Status.SUCCESS) {
      revalidatePath("/category");
      revalidatePath("/admin/categories");
    }
    return result;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Редагування категорії</h1>
        <Link
          href="/admin/categories"
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку категорій
        </Link>
      </div>
      <CategoryForm
        handleAction={save}
        category={category}
        parentCategory={allCats}
      />
    </div>
  );
}
