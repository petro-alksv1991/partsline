// app/admin/orders/page.tsx
"use client";
import {
  fmtMoney,
  getStatusOrder,
  getStatusPayment,
} from "@/utils/pages/orders.helper";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { DateTimeUtils } from "@/utils/common/date-time.utils";
import { OrderStatus, Order } from "@prisma/client";
import { useEffect, useState } from "react";
import { EditAction, RowActions } from "@/components/admin/RowActions";
import { PAGE_SIZE } from "@/utils/app-constants";
applyGoogleTranslateFix();

interface OrdersResponse {
  orders: Order[];
  total: number;
  page: number;
  take: number;
  hasMore: boolean;
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  useEffect(() => {
    fetchOrders(page);
  }, [page]);

  async function fetchOrders(p: number) {
    try {
      setLoading(true);
      const res = await fetch(
        `/api/orders?page=${p}&take=${PAGE_SIZE}`,
        { cache: "no-store" },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: OrdersResponse = await res.json();
      setOrders(data.orders);
      setTotal(data.total);
    } catch (e: any) {
      setErr(e?.message ?? "Помилка завантаження");
    } finally {
      setLoading(false);
    }
  }

  function goTo(p: number) {
    if (p < 1 || p > totalPages || p === page) return;
    setPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (err) return <div className="p-6 text-red-600">Помилка: {err}</div>;

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Замовлення</h1>
      </div>

      <div className="relative overflow-x-auto rounded-md border bg-white">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-md bg-white/70">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2 text-left">ID</th>
              <th className="px-3 py-2 text-left">Клієнт</th>
              <th className="px-3 py-2 text-left">Створено в</th>
              <th className="px-3 py-2 text-left">Сума</th>
              <th className="px-3 py-2 text-left">Статус замовлення</th>
              <th className="px-3 py-2 text-left">Статус оплати</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id} className="border-t">
                <td className="px-3 py-2 text-left">#{order.id}</td>
                <td className="px-3 py-2 text-left">{order.customerName}</td>
                <td className="px-3 py-2 text-left">
                  {DateTimeUtils.formatDate(order.createdAt)}
                </td>
                <td className="px-3 py-2 text-left">
                  {fmtMoney(Number(order.totalGross))}
                </td>
                <td className="px-3 py-2 text-center">
                  {order.status === OrderStatus.PENDING ? (
                    <span className="block rounded-full border border-green-400 bg-green-200 px-2 py-0.5 text-xs w-[8rem]">
                      {getStatusOrder(order.status)}
                    </span>
                  ) : (
                    <span className="block rounded-full border px-2 py-0.5 text-xs w-[8rem]">
                      {getStatusOrder(order.status)}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-center">
                  <span className="block rounded-full border px-2 py-0.5 text-xs w-[8rem]">
                    {getStatusPayment(order.paymentStatus)}
                  </span>
                </td>
                <td className="px-3 py-2 text-right">
                  <RowActions>
                    <EditAction href={`/admin/orders/${order.id}`} />
                  </RowActions>
                </td>
              </tr>
            ))}

            {!loading && !orders.length && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-gray-500">
                  Поки немає замовлень.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-col gap-3 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Показано {from}–{to} з {total} замовлень
          </span>
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            {page > 1 ? (
              <button
                onClick={() => goTo(page - 1)}
                disabled={loading}
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50"
              >
                ← Попередня
              </button>
            ) : (
              <span className="rounded-md border px-3 py-1.5 text-gray-300 cursor-not-allowed">
                ← Попередня
              </span>
            )}

            <span className="px-2">
              Стор. {page} / {totalPages}
            </span>

            {page < totalPages ? (
              <button
                onClick={() => goTo(page + 1)}
                disabled={loading}
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50"
              >
                Наступна →
              </button>
            ) : (
              <span className="rounded-md border px-3 py-1.5 text-gray-300 cursor-not-allowed">
                Наступна →
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
