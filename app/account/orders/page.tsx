"use client";

import { useEffect, useState } from "react";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { Package, ChevronLeft, ChevronRight } from "lucide-react";
import { PAGE_SIZE } from "@/utils/app-constants";

type OrderItem = {
  id: number;
  title: string;
  qty: number;
  price: string;
  image?: string | null;
};

type Order = {
  id: number;
  createdAt: string;
  status: string;
  items: OrderItem[];
};

applyGoogleTranslateFix();

const STATUS_LABELS: Record<string, { label: string; className: string }> = {
  PENDING: {
    label: "En attente",
    className: "bg-yellow-50 text-yellow-700 border-yellow-200",
  },
  CONFIRMED: {
    label: "Confirmée",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  SHIPPED: {
    label: "Expédiée",
    className: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  DELIVERED: {
    label: "Livrée",
    className: "bg-green-50 text-green-700 border-green-200",
  },
  CANCELLED: {
    label: "Annulée",
    className: "bg-red-50 text-red-700 border-red-200",
  },
};

function getStatus(raw: string) {
  return (
    STATUS_LABELS[raw?.toUpperCase()] ?? {
      label: raw,
      className: "bg-gray-50 text-gray-700 border-gray-200",
    }
  );
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/orders/my", { cache: "no-store" });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || "Помилка");
        setOrders(data?.orders || []);
      } catch (e: unknown) {
        setErr((e as Error)?.message || "Server error");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading)
    return (
      <div className="flex h-40 items-center justify-center">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );

  if (err)
    return (
      <div className="flex h-40 items-center justify-center">
        <p className="text-red-600 text-sm">{err}</p>
      </div>
    );

  const totalPages = Math.ceil(orders.length / PAGE_SIZE);
  const paginated = orders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Mes commandes</h2>

      {!orders.length ? (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-10 flex flex-col items-center gap-3 text-center">
          <Package className="w-10 h-10 text-gray-300" />
          <p className="text-gray-500 text-sm">Aucune commande pour le moment.</p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {paginated.map((o) => {
              const { label, className } = getStatus(o.status);
              return (
                <div
                  key={o.id}
                  className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden"
                >
                  {/* Order header */}
                  <div className="px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                        <Package className="w-4 h-4 text-blue-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 text-sm">
                          Commande #{o.id}
                        </p>
                        <p className="text-xs text-gray-500">
                          {new Date(o.createdAt).toLocaleDateString("fr-FR", {
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                          })}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${className}`}
                    >
                      {label}
                    </span>
                  </div>

                  {/* Order items */}
                  <div className="border-t border-gray-100 divide-y divide-gray-100">
                    {o.items.map((it) => (
                      <div key={it.id} className="px-5 py-4 flex items-center gap-4">
                        {it.image && (
                          <img
                            src={it.image}
                            alt={it.title}
                            className="w-14 h-14 object-contain rounded-lg border border-gray-100 bg-gray-50 shrink-0"
                          />
                        )}
                        <p className="flex-1 min-w-0 font-medium text-sm text-gray-900">
                          {it.title}{" "}
                          <span className="text-gray-400 font-normal">× {it.qty}</span>
                        </p>
                        <div className="shrink-0 font-semibold text-sm text-gray-900">
                          {it.price} €
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-gray-500">
                {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, orders.length)} sur {orders.length}
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
                  .reduce<(number | "…")[]>((acc, p, idx, arr) => {
                    if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("…");
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, idx) =>
                    p === "…" ? (
                      <span key={`ellipsis-${idx}`} className="px-1 text-gray-400 text-sm">…</span>
                    ) : (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPage(p)}
                        className={`min-w-[32px] h-8 rounded-lg text-xs font-medium border transition-colors ${
                          page === p
                            ? "bg-blue-600 text-white border-blue-600"
                            : "border-gray-200 text-gray-700 hover:bg-gray-100"
                        }`}
                      >
                        {p}
                      </button>
                    )
                  )}

                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
