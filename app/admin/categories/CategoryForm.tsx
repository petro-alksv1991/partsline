"use client";
import { Category } from "@prisma/client";
import CategoryImageField from "@/components/admin/CategoryImageField";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Message from "@/components/common/message/Message";
import { SelectCategory } from "@/components/admin/categories/SelectCategory";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { Status } from "@/utils/common/status-action.utils";
import { runAdminAction } from "@/utils/admin/admin-action.client";

applyGoogleTranslateFix();

interface CategorySelect  {
  id: number;
  name: string;
  children?: CategorySelect[];
}
export function CategoryForm({
  category,
  parentCategory,
  handleAction,
}: {
  category?: Category;
  parentCategory: CategorySelect[];
  handleAction: any;
}) {
  const [message, setMessage] = useState(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function submit(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      const result = await runAdminAction(() => handleAction(formData));
      if (!result) return;

      if (result?.status === Status.SUCCESS) {
        router.push("/admin/categories");
        return;
      }

      setMessage(result);
    });
  }
  return (
    <div>
      {message && (
        <Message message={message?.message} severity={message?.status} />
      )}

      <form action={submit}>
        <div className="grid grid-cols-1 gap-4">
          <label className="space-y-1">
            <span className="text-sm text-gray-600">Назва *</span>
            <input
              name="name"
              required
              className="w-full rounded border px-3 py-2"
              defaultValue={category?.name}
            />
          </label>
          <label className="space-y-1">
            <span className="text-sm text-gray-600">Slug (необов’язково)</span>
            <input
              name="slug"
              placeholder="auto з назви"
              className="w-full rounded border px-3 py-2"
              defaultValue={category?.slug}
            />
          </label>
          <div className="sm:col-span-2">
            <CategoryImageField initial={category?.image || null} />
          </div>
          <div className="flex items-center gap-3">
            <input
              id="showOnHome"
              name="showOnHome"
              type="checkbox"
              className="h-4 w-4"
              defaultChecked={category?.showOnHome}
            />
            <label htmlFor="showOnHome">Показувати на головній</label>
          </div>
          <label className="space-y-1">
            <span className="text-sm text-gray-600">Сортування</span>
            <input
              name="sort"
              type="number"
              defaultValue={category?.sort || 0}
              className="w-full rounded border px-3 py-2"
            />
          </label>

          <label className="space-y-1">
            <span className="text-sm text-gray-600">Батьківська категорія</span>
            <SelectCategory categories={parentCategory} selectedValue={category?.parentId ?? undefined} />
          </label>
        </div>

        <div className="flex gap-3 pt-2">
          <button className="w-full rounded bg-black px-4 py-2 text-white  flex justify-center">
            {isPending && (
              <div className="w-6 h-6 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
            )}
            {!isPending && <span>Зберегти</span>}
          </button>
        </div>
      </form>
    </div>
  );
}
