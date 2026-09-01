"use client";
// @ts-ignore
import "@/styles/admin/order-edit.css";
import {
  fmtMoney,
  getDeliveryTypeLabel,
  getStatusOrder,
  getStatusPayment,
} from "@/utils/pages/orders.helper";
import OrderItem from "./OrderItem";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import { DeliveryType, isPickupDelivery } from "@/utils/cart/delivery.utils";
import { FormEvent, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Message from "../common/message/Message";
import { runAdminAction } from "@/utils/admin/admin-action.client";
import { Status } from "@/utils/common/status-action.utils";

type SavedOrderFields = {
  deliveryType: DeliveryType;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  deliveryPrice: number;
  totalGross: number;
};

export default function OrderForm({ order, handleAction }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState(null);
  const orderStatusOptions = Object.values(OrderStatus);
  const paymentStatusOptions = Object.values(PaymentStatus);
  const deliveryTypeOptions = Object.values(DeliveryType);

  const [selectedDeliveryType, setSelectedDeliveryType] = useState(
    order.deliveryType ?? DeliveryType.HOME,
  );
  const [selectedOrderStatus, setSelectedOrderStatus] = useState(
    order.status ?? OrderStatus.PENDING,
  );
  const [selectedPaymentStatus, setSelectedPaymentStatus] = useState(
    order.paymentStatus ?? PaymentStatus.PENDING,
  );
  const [deliveryPrice, setDeliveryPrice] = useState(order.deliveryPrice);
  const [totalGross, setTotalGross] = useState(order.totalGross);
  const isPickup = isPickupDelivery(selectedDeliveryType);
  const addressRequired = !isPickup;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setMessage(null);

    startTransition(async () => {
      const result = await runAdminAction(() => handleAction(formData));
      if (!result) return;
      setMessage(result);

      if (result.status === Status.SUCCESS) {
        const saved = result.data as SavedOrderFields | undefined;
        if (saved) {
          setSelectedDeliveryType(saved.deliveryType);
          setSelectedOrderStatus(saved.status);
          setSelectedPaymentStatus(saved.paymentStatus);
          setDeliveryPrice(saved.deliveryPrice);
          setTotalGross(saved.totalGross);
        } else {
          setSelectedDeliveryType(formData.get("delivery-type") as DeliveryType);
          setSelectedOrderStatus(formData.get("order-status") as OrderStatus);
          setSelectedPaymentStatus(formData.get("payment-status") as PaymentStatus);
        }
        router.refresh();
      }
    });
  }

  return (
    <div className="grid gap-3 grid-cols-1 lg:grid-cols-2 order-container">
      <div className="rounded-md border bg-white p-2">
        {message && (
          <Message message={message?.message} severity={message?.status} />
        )}
        <form onSubmit={handleSubmit} autoComplete="off" className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm">Клієнт *</label>
            <input
              name="customer-name"
              autoComplete="off"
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
              autoComplete="off"
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerEmail ?? ""}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Тип доставки</label>
            <select
              name="delivery-type"
              className="w-full rounded border px-3 py-2"
              value={selectedDeliveryType}
              onChange={(e) =>
                setSelectedDeliveryType(e.target.value as DeliveryType)
              }
            >
              {deliveryTypeOptions.map((type) => (
                <option key={type} value={type}>
                  {getDeliveryTypeLabel(type)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm">Статус замовоення</label>

            <select
              name="order-status"
              className="w-full rounded border px-3 py-2"
              value={selectedOrderStatus}
              onChange={(e) =>
                setSelectedOrderStatus(e.target.value as OrderStatus)
              }
            >
              {orderStatusOptions.map((status) => (
                <option key={status} value={status}>
                  {getStatusOrder(status)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm">Статус оплати</label>
            <select
              name="payment-status"
              className="w-full rounded border px-3 py-2"
              value={selectedPaymentStatus}
              onChange={(e) =>
                setSelectedPaymentStatus(e.target.value as PaymentStatus)
              }
            >
              {paymentStatusOptions.map((status) => (
                <option key={status} value={status}>
                  {getStatusPayment(status)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <span className="mb-1 block text-sm">
              Країна{addressRequired ? " *" : ""}
            </span>
            <input
              name="customer-country"
              required={addressRequired}
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerCountry ?? ""}
            />
          </div>
          <div>
            <span className="mb-1 block text-sm">
              Місто{addressRequired ? " *" : ""}
            </span>
            <input
              name="customer-city"
              required={addressRequired}
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerCity ?? ""}
            />
          </div>
          <div>
            <span className="mb-1 block text-sm">
              Вулиця{addressRequired ? " *" : ""}
            </span>
            <input
              name="customer-street"
              required={addressRequired}
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerStreet ?? ""}
            />
          </div>
          <div>
            <span className="mb-1 block text-sm">
              Номер будинку{addressRequired ? " *" : ""}
            </span>
            <input
              name="customer-house"
              required={addressRequired}
              className="w-full rounded border px-3 py-2"
              defaultValue={order.customerHouse ?? ""}
            />
          </div>
          <div>
            <span className="mb-1 block text-sm">
              Zip{addressRequired ? " *" : ""}
            </span>
            <input
              name="customer-zip"
              required={addressRequired}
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
          <div className="w-full max-w-[10rem] space-y-1">
            <div className="flex justify-between text-sm gap-4">
              <span>Сума:</span>
              <span>{fmtMoney(order.totalNet)}</span>
            </div>
            <div className="flex justify-between text-sm gap-4">
              <span>Доставка:</span>
              <span>{fmtMoney(deliveryPrice)}</span>
            </div>
            <div className="flex justify-between font-semibold gap-4">
              <span>Разом:</span>
              <span>{fmtMoney(totalGross)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
