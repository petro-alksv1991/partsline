// app/admin/products/new/page.tsx
import Link from "next/link";
import { revalidatePath } from "next/cache";
import ProductsForm from "../../../../components/admin/ProductsForm";
import { Status } from "@/utils/common/status-action.utils";
import { StatusAction } from "@/utils/common/status-action.utils";
import { createProduct, getCategoriesForProduct } from "@/actions/admin/product.action";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";
import logger from "@/lib/logger";

export default async function NewProductPage() {
  // Catégories для селекту
  const categories = await getCategoriesForProduct();

  const normalizedCategories = categories.map((root) => ({
    ...root,
    id: Number(root.id),
    parentId: root.parentId ? Number(root.parentId) : null,
    image: root.image ?? "",
    children: root.children.map((child) => ({
      ...child,
      id: Number(child.id),
      parentId: child.parentId ? Number(child.parentId) : null,
      image: child.image ?? "",
      children: [],
    })),
  }));


  async function create(
    urls: string[],
    longDescription: string,
    formData: FormData,
  ) {
    "use server";

    const auth = await guardAdminMutation();
    if (isAdminUnauthorized(auth)) return auth;

    const name = formData.get("name") ?? "(невідомо)";
    logger.info({ name, urlsCount: urls.length }, "create [new product]: creating product");

    const result = await createProduct(urls, longDescription, formData);

    if (result?.status === Status.ERROR) {
      logger.warn({ name, message: result.message }, "create [new product]: createProduct returned error");
      return result;
    }

    logger.info({ name }, "create [new product]: product created successfully");
    revalidatePath("/products");
    revalidatePath("/admin/products");
    return StatusAction.success("Товар створено");
  }


    // Якщо немає категорій — запропонуємо спочатку створити
  if (categories.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Новий товар</h1>
        <p className="text-gray-600">
          Спочатку створіть хоча б одну категорію.
        </p>
        <Link
          href="/admin/categories/new"
          className="inline-flex items-center rounded-md border px-3 py-2 hover:bg-gray-50"
        >
          Додати категорію
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Новий товар</h1>
        <Link
          href="/admin/products"
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку товарів
        </Link>
      </div>

      <ProductsForm
        normalizedCategories={normalizedCategories}
        handleAction={create}
      />
    </div>
  );
}
