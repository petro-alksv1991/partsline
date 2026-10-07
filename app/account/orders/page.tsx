"use client";

import { useEffect, useState } from "react";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { ChevronLeft, ChevronRight, Package } from "lucide-react";
import { PAGE_SIZE } from "@/utils/app-constants";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { OrderCard, type CustomerOrder } from "@/components/account/customer-order";

applyGoogleTranslateFix();

export default function OrdersPage() {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/orders/my", { cache: "no-store" });
        const data = await res.json().catch(() => null);
        if (res.status === 401) throw new Error("Connectez-vous pour voir vos commandes.");
        if (!res.ok) throw new Error(data?.error || "Impossible de charger vos commandes.");
        setOrders(data?.orders || []);
      } catch (e: unknown) {
        setErr((e as Error)?.message || "Impossible de charger vos commandes.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="flex w-full flex-col gap-5">
      <div className="flex items-start gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-bold tracking-tight text-gray-900 md:text-2xl">Mes commandes</h1>
          <p className="text-sm text-gray-500">
            Retrouvez ici l&apos;historique de toutes vos commandes.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex h-40 items-center justify-center">
          <Spinner className="size-8 text-brand-red" />
        </div>
      ) : err ? (
        <Card className="items-center rounded-2xl border border-gray-200 px-6 py-10 text-center shadow-sm ring-0">
          <p className="text-sm text-red-600">{err}</p>
        </Card>
      ) : !orders.length ? (
        <Card className="items-center gap-3 rounded-2xl border border-gray-200 px-6 py-12 text-center shadow-sm ring-0">
          <Package className="size-10 text-gray-300" />
          <p className="text-sm text-gray-500">Aucune commande pour le moment.</p>
        </Card>
      ) : (
        <OrdersList orders={orders} page={page} setPage={setPage} />
      )}
    </div>
  );
}

function OrdersList({
  orders,
  page,
  setPage,
}: {
  orders: CustomerOrder[];
  page: number;
  setPage: (value: number | ((current: number) => number)) => void;
}) {
  const totalPages = Math.ceil(orders.length / PAGE_SIZE);
  const paginated = orders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <div className="flex flex-col gap-4">
        {paginated.map((order, index) => (
          <OrderCard key={order.id} order={order} defaultOpen={index === 0 && page === 1} />
        ))}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-1">
          <p className="text-xs text-gray-500">
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, orders.length)} sur {orders.length}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page === 1}
              className="rounded-lg border border-gray-200 p-1.5 text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-4" />
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((value) => value === 1 || value === totalPages || Math.abs(value - page) <= 1)
              .reduce<(number | "…")[]>((acc, value, idx, arr) => {
                if (idx > 0 && value - (arr[idx - 1] as number) > 1) acc.push("…");
                acc.push(value);
                return acc;
              }, [])
              .map((value, idx) =>
                value === "…" ? (
                  <span key={`ellipsis-${idx}`} className="px-1 text-sm text-gray-400">
                    …
                  </span>
                ) : (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setPage(value)}
                    className={`h-8 min-w-8 rounded-lg border text-xs font-medium transition-colors ${
                      page === value
                        ? "border-brand-red bg-brand-red text-white"
                        : "border-gray-200 text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    {value}
                  </button>
                )
              )}

            <button
              type="button"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={page === totalPages}
              className="rounded-lg border border-gray-200 p-1.5 text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
