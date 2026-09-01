// app/admin/categories/new/page.tsx
import { revalidatePath } from "next/cache";
import {
  createCategory,
  getAllCategories,
} from "@/actions/admin/categories.action";
import { CategoryForm } from "../../../../components/admin/categories/CategoryForm";
import { Status } from "@/utils/common/status-action.utils";
import Link from "next/link";

export default async function NewCategoryPage() {
  const allCats = await getAllCategories();

  async function handleAction(formData: FormData) {
    "use server";

    const result = await createCategory(formData);

    if (result?.status === Status.SUCCESS) {
      revalidatePath("/category");
      revalidatePath("/admin/categories");
    }

    return result;
  }

  return (
    <div className="space-y-5 mx-auto max-w-2xl">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Нова категорія</h1>
        <Link
          href="/admin/categories"
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку категорій
        </Link>
      </div>
      <CategoryForm handleAction={handleAction} parentCategory={allCats} />
    </div>
  );
}
