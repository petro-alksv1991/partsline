"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { Decimal } from "@prisma/client/runtime/client";
import { HandleError } from "@/utils/common/handle-error.utils";
import { StatusAction } from "@/utils/common/status-action.utils";
import logger from "@/lib/logger";
import { z } from "zod";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";

const invoiceSchema = z.object({
  number: z.string().min(1, "Номер накладної є обов'язковим"),
});

type ItemInput = {
  productId: number;
  price: number;
  qty: number;
};

export async function getInvoiceById(id: number) {
  return prisma.invoice.findUnique({
    where: { id },
    include: {
      items: {
        include: {
          product: {
            select: { title: true, code: true, quantityStore: true },
          },
        },
      },
    },
  });
}

export async function generateInvoiceNumber(): Promise<string> {
  const last = await prisma.invoice.findFirst({
    orderBy: { id: "desc" },
    select: { number: true },
  });

  if (!last) return "INV-0001";

  const match = last.number.match(/(\d+)$/);
  const next = match ? parseInt(match[1], 10) + 1 : 1;
  return `INV-${String(next).padStart(4, "0")}`;
}


export async function createInvoice(formData: FormData) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'createInvoice' });
  const number = (formData.get("number") as string)?.trim() || await generateInvoiceNumber();
  const date = formData.get("date") as string;
  const supplier = (formData.get("supplier") as string)?.trim() || null;
  const itemsRaw = formData.get("items") as string;

  log.info({ params: { number, date, supplier } }, 'Create invoice');

  const validation = invoiceSchema.safeParse({ number });
  if (!validation.success) {
    const error = validation.error.issues[0].message;
    log.error({ error, params: { number } }, 'Validation failed');
    return StatusAction.error(error);
  }

  let items: ItemInput[] = [];
  try {
    items = JSON.parse(itemsRaw || "[]");
  } catch {
    log.error({ error: 'Invalid items format' }, 'Validation failed');
    return StatusAction.error("Невірний формат позицій");
  }

  if (items.length === 0) {
    log.error({ error: 'No items in invoice', params: { number } }, 'Validation failed');
    return StatusAction.error("Накладна не містить жодної позиції");
  }

  const total = items.reduce((sum, it) => sum + it.price * it.qty, 0);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.invoice.create({
        data: {
          number,
          date: date ? new Date(date) : new Date(),
          supplier,
          total: new Decimal(total),
          items: {
            create: items.map((it) => ({
              productId: it.productId,
              price: new Decimal(it.price),
              qty: it.qty,
            })),
          },
        },
      });

      for (const it of items) {
        const product = await tx.product.findUniqueOrThrow({
          where: { id: it.productId },
          select: { price: true },
        });

        const priceChanged = !product.price.equals(new Decimal(it.price));

        await tx.product.update({
          where: { id: it.productId },
          data: {
            quantityStore: { increment: it.qty },
            ...(priceChanged ? { price: new Decimal(it.price) } : {}),
          },
        });
      }
    });
    log.info({ result: { number, itemCount: items.length, total } }, 'Invoice created');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { number } }, 'Create invoice failed');
    return StatusAction.error(message);
  }

  revalidatePath("/admin/invoice");
  return StatusAction.success("Накладну створено");
}

export async function updateInvoice(id: number, formData: FormData) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'updateInvoice' });
  const number = (formData.get("number") as string)?.trim();
  const date = formData.get("date") as string;
  const supplier = (formData.get("supplier") as string)?.trim() || null;
  const itemsRaw = formData.get("items") as string;

  log.info({ params: { id, number, supplier } }, 'Update invoice');

  const validation = invoiceSchema.safeParse({ number });
  if (!validation.success) {
    const error = validation.error.issues[0].message;
    log.error({ error, params: { id, number } }, 'Validation failed');
    return StatusAction.error(error);
  }

  let items: ItemInput[] = [];
  try {
    items = JSON.parse(itemsRaw || "[]");
  } catch {
    log.error({ error: 'Invalid items format', params: { id } }, 'Validation failed');
    return StatusAction.error("Невірний формат позицій");
  }

  if (items.length === 0) {
    log.error({ error: 'No items in invoice', params: { id } }, 'Validation failed');
    return StatusAction.error("Накладна не містить жодної позиції");
  }

  const total = items.reduce((sum, it) => sum + it.price * it.qty, 0);

  try {
    await prisma.$transaction(async (tx) => {
      const existingItems = await tx.invoiceItem.findMany({ where: { invoiceId: id } });

      for (const item of existingItems) {
        await tx.product.update({
          where: { id: item.productId },
          data: { quantityStore: { decrement: item.qty } },
        });
      }

      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });

      await tx.invoice.update({
        where: { id },
        data: {
          number,
          date: date ? new Date(date) : new Date(),
          supplier,
          total: new Decimal(total),
          items: {
            create: items.map((it) => ({
              productId: it.productId,
              price: new Decimal(it.price),
              qty: it.qty,
            })),
          },
        },
      });

      for (const it of items) {
        const product = await tx.product.findUniqueOrThrow({
          where: { id: it.productId },
          select: { price: true },
        });

        const priceChanged = !product.price.equals(new Decimal(it.price));

        await tx.product.update({
          where: { id: it.productId },
          data: {
            quantityStore: { increment: it.qty },
            ...(priceChanged ? { price: new Decimal(it.price) } : {}),
          },
        });
      }
    });
    log.info({ result: { id, number, itemCount: items.length, total } }, 'Invoice updated');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id, number } }, 'Update invoice failed');
    return StatusAction.error(message);
  }

  revalidatePath("/admin/invoice");
  return StatusAction.success("Накладну оновлено");
}

export async function deleteInvoice(formData: FormData) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'deleteInvoice' });
  const id = Number(formData.get("id"));
  log.info({ params: { id } }, 'Delete invoice');

  if (!id) {
    log.error({ error: 'ID not provided' }, 'Validation failed');
    throw new Error("ID не вказано");
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      await tx.invoice.delete({ where: { id } });
    });
    log.info({ result: { id } }, 'Invoice deleted');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id } }, 'Delete invoice failed');
    return StatusAction.error(message);
  }

  revalidatePath("/admin/invoice");
  return StatusAction.success("Накладну видалено");
}

export async function deleteInvoiceById(id: number) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'deleteInvoiceById' });
  log.info({ params: { id } }, 'Delete invoice by id');

  try {
    await prisma.$transaction(async (tx) => {
      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      await tx.invoice.delete({ where: { id } });
    });
    log.info({ result: { id } }, 'Invoice deleted');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id } }, 'Delete invoice failed');
    return StatusAction.error(message);
  }

  revalidatePath("/admin/invoice");
  return StatusAction.success("Накладну видалено");
}
