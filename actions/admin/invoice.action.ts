"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Decimal } from "@prisma/client/runtime/library";
import { HandleError } from "@/utils/handle-error.utils";
import { StatusAction } from "@/utils/status-action.utils";
import { z } from "zod";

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
  const number = (formData.get("number") as string)?.trim() || await generateInvoiceNumber();
  const date = formData.get("date") as string;
  const supplier = (formData.get("supplier") as string)?.trim() || null;
  const itemsRaw = formData.get("items") as string;

  const validation = invoiceSchema.safeParse({ number });
  if (!validation.success) {
    return StatusAction.error(validation.error.errors[0].message);
  }

  let items: ItemInput[] = [];
  try {
    items = JSON.parse(itemsRaw || "[]");
  } catch {
    return StatusAction.error("Невірний формат позицій");
  }

  if (items.length === 0) return StatusAction.error("Накладна не містить жодної позиції");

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
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    return StatusAction.error(message);
  }

  revalidatePath("/admin/invoice");
  redirect("/admin/invoice");
}

export async function updateInvoice(id: number, formData: FormData) {
  const number = (formData.get("number") as string)?.trim();
  const date = formData.get("date") as string;
  const supplier = (formData.get("supplier") as string)?.trim() || null;
  const itemsRaw = formData.get("items") as string;

  const validation = invoiceSchema.safeParse({ number });
  if (!validation.success) {
    return StatusAction.error(validation.error.errors[0].message);
  }

  let items: ItemInput[] = [];
  try {
    items = JSON.parse(itemsRaw || "[]");
  } catch {
    return StatusAction.error("Невірний формат позицій");
  }

  if (items.length === 0) return StatusAction.error("Накладна не містить жодної позиції");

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
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    return StatusAction.error(message);
  }

  revalidatePath("/admin/invoice");
  redirect("/admin/invoice");
}

export async function deleteInvoice(formData: FormData) {
  const id = Number(formData.get("id"));

  if (!id) throw new Error("ID не вказано");

  try {
    await prisma.$transaction(async (tx) => {
      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      await tx.invoice.delete({ where: { id } });
    });

    
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    console.error("Помилка при видаленні накладної:", message);
    return StatusAction.error(message);
  }

  revalidatePath("/admin/invoice");
}

export async function deleteInvoiceById(id: number) {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      await tx.invoice.delete({ where: { id } });
    });
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    console.error("Помилка при видаленні накладної:", message);
    return StatusAction.error(message);
  }

  revalidatePath("/admin/invoice");
}
