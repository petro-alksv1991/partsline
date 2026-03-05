// app/admin/categories/[id]/page.tsx
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { CategoryForm } from "../CategoryForm";
import {
  getAllCategoriesExceptId,
  getCategoryById,
  updateCategory,
} from "@/actions/admin/categories.action";
import { Status } from "@/utils/status-action.utils";
import Link from "next/link";

export default async function EditCategoryPage({
  params,
}: {
  params: { id: string };
}) {
  const id = Number(params.id);
  const category = await getCategoryById(id);

  if (!category) return notFound();

  const allCats = await getAllCategoriesExceptId(id);

  async function save(formData: FormData) {
    "use server";
    const result = await updateCategory(formData, category.image, id);

    if (result?.status !== Status.ERROR) {
      revalidatePath("/category");
      revalidatePath("/admin/categories");
      redirect("/admin/categories");
    }
    return result;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Редагування категорії</h1>
        <Link
          href="/admin/categories"
          className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
        >
          ← До списку категорій
        </Link>
      </div>
      <CategoryForm
        handleAction={save}
        category={category}
        parentCategory={allCats as any}
      />
    </div>
  );
}
