"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { Package, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";

type OrderItem = {
  id: number;
  title: string;
  qty: number;
  price: string;
  image?: string | null;
  productDescription?: string | null;
  productSlug?: string | null;
};

type Order = {
  id: number;
  createdAt: string;
  status: string;
  totalGross: string;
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
  const [open, setOpen] = useState<Record<number, boolean>>({});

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

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Mes commandes</h2>

      {!orders.length ? (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-10 flex flex-col items-center gap-3 text-center">
          <Package className="w-10 h-10 text-gray-300" />
          <p className="text-gray-500 text-sm">Aucune commande pour le moment.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const expanded = !!open[o.id];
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

                  <div className="flex items-center gap-3 flex-wrap">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${className}`}
                    >
                      {label}
                    </span>
                    <span className="font-semibold text-gray-900 text-sm">
                      {o.totalGross}
                    </span>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors border border-gray-200"
                      onClick={() =>
                        setOpen((s) => ({ ...s, [o.id]: !expanded }))
                      }
                      aria-expanded={expanded}
                    >
                      {expanded ? (
                        <>
                          Masquer <ChevronUp className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          Détails <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Order items */}
                {expanded && (
                  <div className="border-t border-gray-100 divide-y divide-gray-100">
                    {o.items.map((it) => (
                      <div key={it.id} className="px-5 py-4 flex items-start gap-4">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm text-gray-900">
                            {it.title}{" "}
                            <span className="text-gray-400 font-normal">
                              × {it.qty}
                            </span>
                          </p>
                          {it.productDescription ? (
                            <p
                              className="text-xs text-gray-500 mt-1 line-clamp-3"
                            >
                              {it.productDescription}
                            </p>
                          ) : (
                            <p className="text-xs text-gray-400 mt-1">
                              Description indisponible.
                            </p>
                          )}
                          {it.productSlug && (
                            <Link
                              href={`/product/${it.productSlug}`}
                              className="inline-flex items-center gap-1 mt-2 text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline"
                            >
                              Voir le produit
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          )}
                        </div>
                        <div className="shrink-0 font-semibold text-sm text-gray-900">
                          {it.price}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
