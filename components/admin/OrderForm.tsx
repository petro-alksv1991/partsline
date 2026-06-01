"use client";
// @ts-ignore
import "@/styles/admin/order-edit.css";
import {
  fmtMoney,
  getStatusOrder,
  getStatusPayment,
} from "@/utils/pages/orders.helper";
import OrderItem from "./OrderItem";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import { useState, useTransition } from "react";
import Message from "../common/message/Message";
import { runAdminAction } from "@/utils/admin/admin-action.client";


export default function OrderForm({ order, handleAction }) {
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState(null);
  const orderStatus = Object.entries(OrderStatus);
  const paymentStatus = Object.entries(PaymentStatus);

  function submit(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      const result = await runAdminAction(() => handleAction(formData));
      if (!result) return;
      setMessage(result);
    });
  }

  return (
    <div className="grid gap-1 grid-cols-2 order-container">
      <div className="rounded-md border bg-white p-2">
        {message && (
          <Message message={message?.message} severity={message?.status} />
        )}
        <form action={submit} className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm">Клієнт *</label>
            <input
              name="customer-name"
              required
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerName ?? ""}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Контакти клієнта(тел)*</label>
            <input
              id="customer_phone"
              name="customer_phone"
              autoComplete="off"
              required
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerPhone ?? ""}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Пошта(еmail)</label>
            <input
              name="customer-email"
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerEmail ?? ""}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Статус замовоення</label>

            <select
              name="order-status"
              className="w-full rounded border px-3 py-2"
              defaultValue={order.status ?? ""}
            >
              {orderStatus.map((item, index) => (
                <option key={index} value={item[1]}>
                  {getStatusOrder(item[1])}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm">Статус оплати</label>
            <select
              name="payment-status"
              className="w-full rounded border px-3 py-2"
              defaultValue={order.paymentStatus ?? ""}
            >
              {paymentStatus.map((item, index) => (
                <option key={index} value={item[1]}>
                  {getStatusPayment(item[1])}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm">Країна *</label>
            <input
              name="country"
              required
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerCountry ?? ""}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Місто *</label>
            <input
              name="city"
              required
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerCity ?? ""}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Вулиця *</label>
            <input
              name="street"
              required
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerStreet ?? ""}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Номер будинку *</label>
            <input
              name="house"
              required
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerHouse ?? ""}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Zip *</label>
            <input
              name="zip"
              required
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerZip ?? ""}
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              className="flex justify-center w-full rounded-md bg-black px-4 py-3 text-white hover:opacity-90"
            >
              {isPending && (
                <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              )}
              {!isPending && <span>Зберегти</span>}
            </button>
          </div>
        </form>
      </div>
      <div className="rounded-md border bg-white p-2 h-full">
        <div className="grid gap-3 order-item-container">
          {order.items.map((item, index) => (
            <OrderItem key={index} item={item} />
          ))}
        </div>
        <div className=" flex justify-end px-4 py-3">
          <div className="space-y-1 w-[10rem]">
            <div className="flex justify-between text-sm gap-4">
              <span>Сума:</span>
              <span>{fmtMoney(order.totalNet)}</span>
            </div>
            <div className="flex justify-between text-sm gap-4">
              <span>Доставка:</span>
              <span>{fmtMoney(order.deliveryPrice)}</span>
            </div>
            <div className="flex justify-between font-semibold gap-4">
              <span>Разом:</span>
              <span>{fmtMoney(order.totalGross)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
