"use server";
import { prisma } from "@/lib/prisma";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";
import { StatusAction } from "@/utils/common/status-action.utils";

export async function removeUser(id: string) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  await prisma.user.delete({ where: { id } });
  return StatusAction.success("Користувача видалено");
}
