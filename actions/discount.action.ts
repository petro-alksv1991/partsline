"use server";
import { prisma } from "@/lib/prisma";

export async function getDiscountPercent(): Promise<number> {
  const discount = await prisma.discount.findFirst();

  if (!discount?.percent) {
    return 0;
  }

  return discount?.percent;
}
