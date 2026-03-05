"use server";
import { prisma } from "@/lib/prisma";

export async function removeUser(id: string) {
  return await prisma.user.delete({ where: { id } });
}