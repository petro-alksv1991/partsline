import { authOptions } from "@/lib/auth";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import ChangePasswordForm from "./ChangePasswordForm";
import { prisma } from "@/lib/prisma";
import * as z from "zod";
import bcrypt from "bcrypt";
import logger from "@/lib/logger";

const schema = z
  .object({
    password: z.string({ message: "Mot de passe requis" }),
    confirmPassword: z.string({ message: "Confirmation du mot de passe requis" }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
  });

async function savePassword(formData: FormData) {
  "use server";
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    logger.warn("savePassword: unauthenticated access attempt");
    redirect("/login");
  }

  const password = formData.get("account-new-password") || undefined;
  const confirmPassword =
    formData.get("account-confirm-new-password") || undefined;
  const result = schema.safeParse({
    password,
    confirmPassword,
  });
  if (!result.success) {
    const message = result?.error?.issues[0]?.message;
    logger.warn({ userId: session.user.id, message }, "savePassword: validation failed");
    return {
      status: "ERROR",
      message,
    };
  }

  const userId: string = session.user.id;
  logger.info({ userId }, "savePassword: updating password");
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
      },
    });
    logger.info({ userId }, "savePassword: password updated successfully");
    return {
      status: "SUCCESS",
      message: "Mot de passe mis à jour avec succès",
    };
  } catch (err) {
    logger.error({ userId, err }, "savePassword: failed to update password");
    return {
      status: "ERROR",
      message: "Impossible de mettre à jour le mot de passe",
    };
  }
}

export default async function PasswordPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  return <ChangePasswordForm handleAction={savePassword} />;
}
