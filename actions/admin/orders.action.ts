import { prisma } from "@/lib/prisma";
import { HandleError } from "@/utils/common/handle-error.utils";
import { PriceUtils } from "@/utils/common/price.utils";
import { StatusAction } from "@/utils/common/status-action.utils";
import { DeliveryType, OrderStatus, PaymentStatus } from "@prisma/client";
import { isPickupDelivery, parseDeliveryType } from "@/utils/cart/delivery.utils";
import { deliveryPrice } from "@/utils/cart/cart.utils";
import logger from "@/lib/logger";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";
import * as z from "zod";

const orderBaseSchema = z.object({
  customerName: z.string({ message: "Поле клієнт обовязкове" }).trim().min(1),
  customerPhone: z.string({ message: "Поле номер телефону обовязкове" }).trim().min(1),
  customerEmail: z.string().email({ message: "Не правильна пошта" }).optional(),
  status: z.string({ message: "Поле статус обовязкове" }).trim(),
  paymentStatus: z.string({ message: "Поле статус оплати обовязкове" }).trim(),
  deliveryType: z.nativeEnum(DeliveryType, { message: "Поле тип доставки обовязкове" }),
});

const orderHomeAddressSchema = orderBaseSchema.extend({
  country: z.string({ message: "Поле країна обовязкове" }).trim().min(1),
  city: z.string({ message: "Поле місто обовязкове" }).trim().min(1),
  street: z.string({ message: "Поле вулиця обовязкове" }).trim().min(1),
  house: z.number({ message: "Поле номер будинку обовязкове" }),
  zip: z.string({ message: "Поле zip обовязкове" }).trim().min(1),
});


export async function getPendingOrdersCount() {
  return prisma.order.count({
    where: {
      status: OrderStatus.PENDING,
      paymentStatus: PaymentStatus.PENDING,
    },
  });
}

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
  const deliveryType = parseDeliveryType(formatDate.get("delivery-type"));
  const rawCountry = String(formatDate.get("customer-country") ?? "").trim();
  const rawCity = String(formatDate.get("customer-city") ?? "").trim();
  const rawStreet = String(formatDate.get("customer-street") ?? "").trim();
  const rawHouse = String(formatDate.get("customer-house") ?? "").trim();
  const rawZip = String(formatDate.get("customer-zip") ?? "").trim();
  const isPickup = isPickupDelivery(deliveryType);

  log.info({
    params: {
      orderId: order.id,
      status,
      paymentStatus,
      customerName,
      customerEmail,
    },
  }, 'Update order');

  const validate = isPickup
    ? orderBaseSchema.safeParse({
        customerName,
        customerPhone,
        customerEmail,
        status,
        paymentStatus,
        deliveryType,
      })
    : orderHomeAddressSchema.safeParse({
        customerName,
        customerPhone,
        customerEmail,
        status,
        paymentStatus,
        deliveryType,
        country: rawCountry,
        city: rawCity,
        street: rawStreet,
        house: rawHouse === "" ? NaN : Number(rawHouse),
        zip: rawZip,
      });

  if (!validate.success) {
    const error = validate?.error?.issues[0]?.message;
    log.error({ error, params: { orderId: order.id } }, 'Validation failed');
    return StatusAction.error(error);
  }

  const { country, city, street, house, zip } = isPickup
    ? {
        country: rawCountry,
        city: rawCity,
        street: rawStreet,
        house: rawHouse === "" ? 0 : Number(rawHouse),
        zip: rawZip,
      }
    : {
        country: rawCountry,
        city: rawCity,
        street: rawStreet,
        house: Number(rawHouse),
        zip: rawZip,
      };

  const alreadyCompleted =
    order.status === OrderStatus.COMPLETED &&
    order.paymentStatus === PaymentStatus.PAID;

  const shouldDeductStock =
    status === OrderStatus.COMPLETED &&
    paymentStatus === PaymentStatus.PAID &&
    !alreadyCompleted;

  const newDeliveryPrice = isPickupDelivery(deliveryType) ? 0 : deliveryPrice;
  const totalNet = Number(order.totalNet);
  const newTotalGross = +(totalNet + newDeliveryPrice).toFixed(2);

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
          deliveryType,
          deliveryPrice: newDeliveryPrice,
          totalGross: newTotalGross,
        },
      });
    });
    log.info({ result: { orderId: order.id, status, paymentStatus, stockDeducted: shouldDeductStock } }, 'Order updated');
    return StatusAction.success('Замовлення оновлено', {
      deliveryType,
      status,
      paymentStatus,
      deliveryPrice: newDeliveryPrice,
      totalGross: newTotalGross,
    });
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { orderId: order.id } }, 'Update order failed');
    return StatusAction.error(message);
  }
}
