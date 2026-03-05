import { OrderStatus, PaymentStatus } from "@prisma/client";

export function getStatusOrder(orderStatus: OrderStatus) {
  const status = {
    [OrderStatus.PENDING]: "В очікуванні",
    [OrderStatus.PROCESSING]: "В оборобці",
    [OrderStatus.COMPLETED]: "Виконано",
    [OrderStatus.CANCELLED]: "Відміна",
  };

  return status[orderStatus];
}
export function getStatusPayment(paymentStatus: PaymentStatus) {
    const status = {
        [PaymentStatus.PENDING]:"В очікуванні",
        [PaymentStatus.PAID]:"Оплачено",
        [PaymentStatus.CANCELED]:"Відміна",
        [PaymentStatus.FAILED]:"Помилка",
        [PaymentStatus.REQUIRES_ACTION]:"Чекає підтвердження",
    }

    return status[paymentStatus];

}

export function fmtMoney(x: string | number) {
  const n = typeof x === "number" ? x : parseFloat(x);
  if (!Number.isFinite(n)) return "—";
  return `${n.toFixed(2)} €`;
}
