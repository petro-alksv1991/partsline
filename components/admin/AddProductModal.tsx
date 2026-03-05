"use client";

import { useEffect, useState } from "react";
import NewProductsForm from "@/components/admin/ProductsForm";
import { createProductForModal } from "@/actions/admin/create-product-for-modal.action";
import type { ProductHit } from "@/components/admin/InvoiceItemModal";

type Props = {
  initialTitle: string;
  onClose: () => void;
  onCreated: (product: ProductHit) => void;
};

export default function AddProductModal({ initialTitle, onClose, onCreated }: Props) {
  const [categories, setCategories] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/categories")
      .then((r) => r.json())
      .then((data) => setCategories(data))
      .catch(() => setError("Не вдалося завантажити категорії"));
  }, []);

  function handleSuccess(data?: any) {
    if (data) {
      onCreated(data as ProductHit);
    } else {
      onClose();
    }
  }

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative mx-auto mt-10 w-[95vw] max-w-5xl rounded-xl bg-white shadow-lg">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-lg font-semibold">Додати товар</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 hover:bg-gray-100"
            aria-label="Закрити"
          >
            ✕
          </button>
        </div>

        <div className="h-[80vh] overflow-y-auto p-4">
          {error && (
            <p className="text-sm text-red-500 mb-4">{error}</p>
          )}
          {!categories && !error && (
            <p className="text-sm text-gray-400">Завантаження…</p>
          )}
          {categories && categories.length === 0 && (
            <p className="text-sm text-gray-500">
              Спочатку створіть хоча б одну категорію.
            </p>
          )}
          {categories && categories.length > 0 && (
            <NewProductsForm
              normalizedCategories={categories}
              handleAction={createProductForModal}
              initialTitle={initialTitle}
              onSuccess={handleSuccess}
            />
          )}
        </div>
      </div>
    </div>
  );
}
