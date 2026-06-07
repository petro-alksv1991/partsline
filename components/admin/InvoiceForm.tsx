"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  createInvoice,
  generateInvoiceNumber,
  updateInvoice,
} from "@/actions/admin/invoice.action";
import Message from "@/components/common/message/Message";
import InvoiceItemModal, {
  type ModalState,
  type ProductHit,
} from "@/components/admin/InvoiceItemModal";
import InvoiceLineItems, {
  type LineItem,
} from "@/components/admin/InvoiceLineItems";
import AddProductModal from "@/components/admin/AddProductModal";
import { runAdminAction } from "@/utils/admin/admin-action.client";
import { Status } from "@/utils/common/status-action.utils";
import { useRouter } from "next/navigation";

type InitialData = {
  id: number;
  number: string;
  date: string;
  supplier: string | null;
  items: LineItem[];
};

export default function InvoiceForm({ initialData }: { initialData?: InitialData }) {
  const isEdit = !!initialData;
  const router = useRouter();

  const [items, setItems] = useState<LineItem[]>(initialData?.items ?? []);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ProductHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState(null);
  const [invoiceNumber, setInvoiceNumber] = useState<string>(initialData?.number ?? "…");
  const [supplier, setSupplier] = useState<string>(initialData?.supplier ?? "");
  const [invoiceDate, setInvoiceDate] = useState<string>(initialData?.date ?? "");
  const [modal, setModal] = useState<ModalState | null>(null);
  const [addProductQuery, setAddProductQuery] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!isEdit) {
      generateInvoiceNumber().then((num) => {
        setInvoiceNumber(num);
        setSupplier(`Постачальник - ${num}`);
      });
      setInvoiceDate(today);
    }
  }, [isEdit, today]);

  function handleQueryChange(value: string) {
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!value.trim()) {
      abortRef.current?.abort();
      setHits([]);
      setSearched(false);
      setSearching(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      abortRef.current?.abort();
      abortRef.current = new AbortController();
      setHits([]);
      setSearching(true);
      try {
        const res = await fetch(`/api/products/search?q=${encodeURIComponent(value)}`, {
          signal: abortRef.current.signal,
        });
        const data: ProductHit[] = await res.json();
        setHits(data);
        setSearched(true);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      } finally {
        setSearching(false);
      }
    }, 300);
  }

  function openModal(hit: ProductHit) {
    const existing = items.find((i) => i.productId === hit.id);
    setModal({
      hit,
      incomingQty: existing ? existing.qty : 0,
      newPrice: existing ? existing.price : parseFloat(hit.price),
    });
  }

  function editItem(idx: number) {
    const it = items[idx];
    setModal({
      hit: {
        id: it.productId,
        title: it.title,
        code: it.code,
        price: String(it.price),
        quantityStore: it.quantityStore,
      },
      incomingQty: it.qty,
      newPrice: it.price,
    });
  }

  function confirmModal() {
    if (!modal) return;
    const { hit, incomingQty, newPrice } = modal;
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === hit.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === hit.id ? { ...i, qty: incomingQty, price: newPrice } : i
        );
      }
      return [
        ...prev,
        {
          productId: hit.id,
          title: hit.title,
          code: hit.code ?? "",
          price: newPrice,
          qty: incomingQty,
          quantityStore: hit.quantityStore,
        },
      ];
    });
    setModal(null);
    abortRef.current?.abort();
    setQuery("");
    setHits([]);
    setSearched(false);
    setSearching(false);
  }

  function removeItem(idx: number) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const fd = new FormData(e.currentTarget);
    fd.set("items", JSON.stringify(items));
    startTransition(async () => {
      const result = await runAdminAction(() =>
        isEdit ? updateInvoice(initialData!.id, fd) : createInvoice(fd),
      );
      if (!result) return;
      setMessage(result);
      if (result.status === Status.SUCCESS) {
        router.push("/admin/invoice");
      }
    });
  }

  return (
    <>
    <form onSubmit={handleSubmit} className="space-y-6">
      {message && (
        <Message message={message?.message} severity={message?.status} />
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700">
            Номер накладної <span className="text-red-500">*</span>
          </label>
          <input
            name="number"
            required
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
            className="rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700">Дата</label>
          <input
            name="date"
            type="date"
            value={invoiceDate}
            onChange={(e) => setInvoiceDate(e.target.value)}
            className="rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700">Постачальник</label>
          <input
            name="supplier"
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
            placeholder="Назва постачальника"
            className="rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300"
          />
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-medium text-gray-700">Позиції</h3>

        <div className="relative">
          <input
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Пошук товару за назвою, кодом або артикулом…"
            className="w-full rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300"
          />

          {(hits.length > 0 || searching || (searched && hits.length === 0)) && (
            <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-white shadow-lg">
              {searching && (
                <li className="px-3 py-2 text-sm text-gray-400">Пошук…</li>
              )}
              {hits.map((h) => (
                <li
                  key={h.id}
                  onClick={() => openModal(h)}
                  className="flex cursor-pointer items-center justify-between px-3 py-2 text-sm hover:bg-gray-50"
                >
                  <span>
                    {h.title}
                    {h.code && (
                      <span className="ml-2 text-gray-400">[{h.code}]</span>
                    )}
                  </span>
                  <span className="text-gray-500">{h.price} €</span>
                </li>
              ))}
              {!searching && searched && hits.length === 0 && (
                <li className="flex flex-col items-center gap-2 px-3 py-3 text-sm text-gray-500">
                  <span>Товар не знайдено</span>
                  <button
                    type="button"
                    onClick={() => setAddProductQuery(query)}
                    className="flex items-center justify-center w-40 h-9 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
                  >
                    + Додати товар
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>

      </div>
      <InvoiceLineItems
        items={items}
        onEdit={editItem}
        onRemove={removeItem}
      />

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={isPending}
          className="flex items-center justify-center w-40 h-9 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-60"
        >
          {isPending ? (
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : isEdit ? "Зберегти зміни" : "Зберегти накладну"}
        </button>
      </div>

    </form>

    {modal && (
      <InvoiceItemModal
        modal={modal}
        onClose={() => setModal(null)}
        onChange={setModal}
        onConfirm={confirmModal}
      />
    )}

    {addProductQuery !== null && (
      <AddProductModal
        initialTitle={addProductQuery}
        onClose={() => setAddProductQuery(null)}
        onCreated={(product) => {
          setAddProductQuery(null);
          openModal(product);
        }}
      />
    )}
    </>
  );
}
