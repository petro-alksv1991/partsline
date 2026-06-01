"use client";

import { signOut } from "next-auth/react";
import { Status } from "@/utils/common/status-action.utils";

export type AdminActionResult = {
  status?: Status | string;
  message?: string;
  data?: unknown;
} | null | undefined;

export function isUnauthorizedResult(result: AdminActionResult): boolean {
  return result?.status === Status.UNAUTHORIZED;
}

export async function logoutAdmin(): Promise<void> {
  await signOut({ callbackUrl: "/admin/login" });
}

export async function handleAdminActionResult(
  result: AdminActionResult,
): Promise<boolean> {
  if (isUnauthorizedResult(result)) {
    await logoutAdmin();
    return true;
  }
  return false;
}

export async function runAdminAction<T extends AdminActionResult>(
  action: () => Promise<T>,
): Promise<T | undefined> {
  try {
    const result = await action();
    if (await handleAdminActionResult(result)) {
      return undefined;
    }
    return result;
  } catch (error) {
    console.error("[admin] mutation failed:", error);
    await logoutAdmin();
    return undefined;
  }
}
