import { authOptions } from "@/lib/auth";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import ChangePasswordForm from "./ChangePasswordForm";
import { prisma } from "@/lib/prisma";
import * as z from "zod";
import bcrypt from "bcrypt";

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
  if (!session?.user?.id) redirect("/login");

  const password = formData.get("account-new-password") || undefined;
  const confirmPassword =
    formData.get("account-confirm-new-password") || undefined;
  const result = schema.safeParse({
    password,
    confirmPassword,
  });
  if (!result.success) {
    return {
      status: "ERROR",
      message: result?.error?.issues[0]?.message,
    };
  }

  const userId: string = session.user.id;
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
      },
    });

    return {
      status:"SUCCESS",
      message:"Mot de passe mis à jour avec succès"
    }
  } catch (e) {
    return {
      status: "ERROR",
      message:"Impossible de mettre à jour le mot de passe"
    };
  }
}

export default async function PasswordPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  return <ChangePasswordForm handleAction={savePassword} />;
}
