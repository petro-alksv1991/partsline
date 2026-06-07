// app/admin/products/[id]/page.tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import ProductsForm from "@/components/admin/ProductsForm";
import {
  getProductById,
  getCategoriesForProduct,
  updateProduct,
  removeProduct,
} from "@/actions/admin/product.action";
import { Status } from "@/utils/common/status-action.utils";
import { StatusAction } from "@/utils/common/status-action.utils";

export default async function EditProductPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const product = await getProductById(id);

  if (!product) notFound();

  const categories = await getCategoriesForProduct();

  const normalizedCategories = categories.map((root) => ({
    ...root,
    id: Number(root.id),
    parentId: root.parentId ? Number(root.parentId) : null,
    children: root.children.map((child) => ({
      ...child,
      id: Number(child.id),
      parentId: child.parentId ? Number(child.parentId) : null,
    })),
  }));

  const initialCategoryId = product.categoryId;
  const initialParentId = product.category.parentId ?? product.category.id;

  async function update(
    urls: string[],
    longDescription: string,
    formData: FormData,
  ) {
    "use server";

    const result = await updateProduct(
      product,
      urls,
      longDescription,
      formData,
    );

    if (result?.status === Status.UNAUTHORIZED) {
      return result;
    }

    if (result?.status != Status.ERROR) {
      revalidatePath("/products");
      revalidatePath("/admin/products");
      return StatusAction.success("Товар оновлено");
    }

    return result;
  }

  async function remove() {
    "use server";

    const result = await removeProduct(id);

    if (result?.status === Status.UNAUTHORIZED) {
      return result;
    }

    if (result?.status != Status.ERROR) {
      revalidatePath("/products");
      revalidatePath("/admin/products");
      return StatusAction.success("Товар видалено");
    }

    return result;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Редагувати товар</h1>
        <Link
          href="/admin/products"
          className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
        >
          ← До списку товарів
        </Link>
      </div>
      <ProductsForm
        normalizedCategories={normalizedCategories}
        handleAction={update}
        handleRemove={remove}
        initialCategoryId={Number(initialCategoryId)}
        initialParentId={Number(initialParentId)}
        product={product}
      />
    </div>
  );
}
