import { prisma } from "@/lib/prisma";
import { HandleError } from "@/utils/common/handle-error.utils";
import { PriceUtils } from "@/utils/common/price.utils";
import { StatusAction } from "@/utils/common/status-action.utils";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import logger from "@/lib/logger";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";
import * as z from "zod";

const schema = z.object({
  customerName: z.string({ message: "Поле клієнт обовязкове" }).trim(),
  customerPhone: z.string({ message: "Поле номер телефону обовязкове" }).trim(),
  customerEmail: z.string().email({ message: "Не правильна пошта" }).optional(),
  status: z.string({ message: "Поле статус обовязкове" }).trim(),
  paymentStatus: z.string({ message: "Поле статус оплати обовязкове" }).trim(),
  country: z.string({ message: "Поле країна обовязкове" }).trim(),
  city: z.string({ message: "Поле місто обовязкове" }).trim(),
  street: z.string({ message: "Поле вулиця обовязкове" }).trim(),
  house: z.number({ message: "Поле номер будинку обовязкове" }),
  zip: z.string({ message: "Поле zip обовязкове" }).trim(),
});


export async function getOrderById(id: number) {
  const data = await prisma.order.findUnique({
    where: { id },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              quantityStore: true,
            },
          },
        },
      },
    },
  });

  return PriceUtils.transformDecimal(data);
}

export async function updateOrder(order, formatDate: FormData) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'updateOrder' });
  const customerName = String(formatDate.get("customer-name")) || null;
  const customerPhone = String(formatDate.get("customer_phone")) || null;
  const customerEmail = String(formatDate.get("customer-email")) || undefined;
  const status = String(formatDate.get("order-status")) as OrderStatus;
  const paymentStatus = String(formatDate.get("payment-status")) as PaymentStatus;
  const country = String(formatDate.get("country")) || null;
  const city = String(formatDate.get("city")) || null;
  const street = String(formatDate.get("street")) || null;
  const house = Number(formatDate.get("house")) || null;
  const zip = String(formatDate.get("zip")) || null;

  log.info({
    params: {
      orderId: order.id,
      status,
      paymentStatus,
      customerName,
      customerEmail,
    },
  }, 'Update order');

  const validate = schema.safeParse({
    customerName,
    customerPhone,
    customerEmail,
    status,
    paymentStatus,
    country,
    city,
    street,
    house,
    zip,
  });

  if (!validate.success) {
    const error = validate?.error?.issues[0]?.message;
    log.error({ error, params: { orderId: order.id } }, 'Validation failed');
    return StatusAction.error(error);
  }

  const alreadyCompleted =
    order.status === OrderStatus.COMPLETED &&
    order.paymentStatus === PaymentStatus.PAID;

  const shouldDeductStock =
    status === OrderStatus.COMPLETED &&
    paymentStatus === PaymentStatus.PAID &&
    !alreadyCompleted;

  try {
    await prisma.$transaction(async (tx) => {
      if (shouldDeductStock) {
        for (const item of order.items) {
          if (!item.productId) continue;

          const product = await tx.product.findUnique({
            where: { id: item.productId },
            select: { quantityStore: true },
          });

          const currentQty = Number(product?.quantityStore ?? 0);
          const newQty = Math.max(0, currentQty - item.qty);

          await tx.product.update({
            where: { id: item.productId },
            data: { quantityStore: newQty },
          });
        }
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          customerName,
          customerPhone,
          customerEmail,
          status,
          paymentStatus,
          customerCountry: country,
          customerCity: city,
          customerStreet: street,
          customerHouse: house,
          customerZip: zip,
        },
      });
    });
    log.info({ result: { orderId: order.id, status, paymentStatus, stockDeducted: shouldDeductStock } }, 'Order updated');
    return StatusAction.success('Замовлення оновлено');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { orderId: order.id } }, 'Update order failed');
    return StatusAction.error(message);
  }
}
