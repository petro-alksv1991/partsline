"use client";
import ProductImageField from "@/components/admin/ProductImageField";
import CategoryPicker from "@/components/admin/CategoryPicker";
import { useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Message from "../common/message/Message";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { Status } from "@/utils/common/status-action.utils";
import { runAdminAction } from "@/utils/admin/admin-action.client";
import { useRouter } from "next/navigation";
const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });

applyGoogleTranslateFix();

const modules = {
  toolbar: [
    ["bold", "italic", "underline", "strike"],
    [
      { list: "ordered" },
      { list: "bullet" },
      { indent: "-1" },
      { indent: "+1" },
    ],
    ["clean"],
  ],
};

const formats = [
  "bold",
  "italic",
  "underline",
  "strike",
  "list",
  "indent",
];

export default function NewProductsForm({
  normalizedCategories,
  handleAction,
  handleRemove = null,
  initialCategoryId = null,
  initialParentId = null,
  product = null,
  initialTitle = "",
  onSuccess = null,
}: {
  normalizedCategories: any[];
  handleAction: (urls: string[], longDescription: string, formData: FormData) => Promise<any>;
  handleRemove?: (() => Promise<any>) | null;
  initialCategoryId?: number | null;
  initialParentId?: number | null;
  product?: any;
  initialTitle?: string;
  onSuccess?: ((data?: any) => void) | null;
}) {
  const initImages = product?.images
    ? product?.images?.map((item) => item.url)
    : [];
  const [urls, setUrls] = useState<string[]>(initImages);
  const [longDescription, setLongDescription] = useState<string>(
    product?.longDescription ?? "",
  );
  const [message, setMessage] = useState(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const priceStr = product?.price?.toString() || "0";

  function submit(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      const result = await runAdminAction(() =>
        handleAction(urls, longDescription, formData),
      );
      if (!result) return;

      setMessage(result);
      if (result?.status === Status.SUCCESS) {
        router.push("/admin/products");
        return;
      }
      if (result?.status !== Status.ERROR && onSuccess) {
        onSuccess(result?.data);
      }
    });
  }

  function remove() {
    setMessage(null);
    startTransition(async () => {
      if (!handleRemove) return;
      const result = await runAdminAction(() => handleRemove());
      if (!result) return;

      setMessage(result);
      if (result?.status === Status.SUCCESS) {
        router.push("/admin/products");
      }
    });
  }

  return (
    <div className="rounded-md border bg-white p-4">
      {message && (
        <Message message={message?.message} severity={message?.status} />
      )}

      <form action={submit} className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <label className="mb-1 block text-sm">Назва *</label>
          <input
            name="title"
            required
            className="w-full rounded border px-3 py-2"
            defaultValue={product?.title ?? initialTitle}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm">SKU (необов’язково)</label>
          <input
            name="sku"
            className="w-full rounded border px-3 py-2"
            defaultValue={product?.sku ?? ""}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm">Slug (необов’язково)</label>
          <input
            name="slug"
            placeholder="якщо порожньо — згенеруємо з назви"
            className="w-full rounded border px-3 py-2"
            defaultValue={product?.slug ?? ""}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm">Ціна (€) *</label>
          <input
            name="price"
            type="number"
            step="0.01"
            min="0"
            required
            className="w-full rounded border px-3 py-2"
            defaultValue={priceStr}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm">Код товару</label>
          <input
            name="code"
            className="w-full rounded border px-3 py-2"
            defaultValue={product?.code ?? ""}
          />
        </div>

         <div>
          <label className="mb-1 block text-sm">Кількість в магазині</label>
          <input
            name="quantityStore"
            type="number"
            min="0"
            defaultValue={product?.quantityStore ?? 0}
            className="w-full rounded border px-3 py-2"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm">Кількість на складі</label>
          <input
            name="quantityStock"
            type="number"
            min="0"
            defaultValue={product?.quantityStock ?? 0}
            className="w-full rounded border px-3 py-2"
          />
        </div>

       

        <div className="md:col-span-2">
          <label className="mb-1 block text-sm">Зображення</label>
          <ProductImageField urls={urls} setUrls={setUrls} />
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block text-sm">Крос-код</label>

          <textarea
            name="crossCode"
            rows={3}
            className="w-full rounded border px-3 py-2"
            defaultValue={product?.crossCode ?? ""}
          />
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block text-sm">Короткий опис</label>
          <textarea
            name="description"
            rows={3}
            className="w-full rounded border px-3 py-2"
            defaultValue={product?.description ?? ""}
          />
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block text-sm">Опис</label>
          <ReactQuill
            theme="snow"
            modules={modules}
            formats={formats}
            value={longDescription}
            onChange={(value) => setLongDescription(value)}
            className="w-full py-2"
          />
        </div>
        <CategoryPicker
          roots={normalizedCategories}
          name="categoryId"
          required
          className="mt-4"
          initialCategoryId={initialCategoryId} // може бути root або підкатегорія — компонент сам розпізнає
          initialParentId={initialParentId}
        />

        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full rounded-md bg-black px-4 py-3 text-white hover:opacity-90 flex justify-center"
          >
            {isPending && (
              <div className="w-6 h-6 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
            )}
            {!isPending && <span>Зберегти</span>}
          </button>
        </div>
      </form>
      {product && (
        <form action={remove}>
          <button
            type="submit"
            className="w-full rounded border border-red-400 px-4 py-2 text-red-600 hover:bg-red-50 mt-4"
          >
            Видалити
          </button>
        </form>
      )}
    </div>
  );
}
