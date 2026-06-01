import ProfileForm from "./ProfileForm";
import { prisma } from "@/lib/prisma";
import * as z from "zod";
import bcrypt from "bcrypt";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";
import { redirect } from "next/navigation";
import { StatusAction } from "@/utils/common/status-action.utils";
import logger from "@/lib/logger";

const schema = z
  .object({
    email: z.string({ message: "Потрібна електронна адреса" }).email({
      message: "Будь ласка, введіть дійсну адресу електронної пошти",
    }),
    password: z.string({ message: "Потрібен пароль" }),
    confirmPassword: z.string({ message: "Потрібне підтвердження пароля" }),
  })
  .required()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Паролі не збігаються",
  });

async function handleAction(formData: FormData) {
  "use server";

  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) {
    logger.warn("handleAction [admin profile]: unauthenticated access attempt");
    return auth;
  }
  const session = auth;

  const email = formData.get("profile-username") || undefined;
  const password = formData.get("profile-password") || undefined;
  const confirmPassword = formData.get("profile-confirm-password") || undefined;

  const result = schema.safeParse({
    email,
    password,
    confirmPassword,
  });

  if (!result.success) {
    const message = result?.error?.issues[0]?.message;
    logger.warn({ userId: session.user.id, email, message }, "handleAction [admin profile]: validation failed");
    return {
      status: "ERROR",
      message,
    };
  }

  const userId: string = session.user.id;
  logger.info({ userId, email }, "handleAction [admin profile]: updating profile");
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        email: String(email),
        passwordHash,
      },
    });
    logger.info({ userId, email }, "handleAction [admin profile]: profile updated successfully");
    return StatusAction.success("Логін і пароль успішно оновлено");
  } catch (e) {
    const message = e?.message ? e?.message : "Не вдалося оновити логін і пароль пароль";
    logger.error({ userId, email, err: e, message }, "handleAction [admin profile]: failed to update profile");
    return StatusAction.error(message);
  }
}

export default async function Profile() {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) redirect("/admin/login");
  
  const userId: string = auth.user.id;
  const user = await prisma.user.findUnique({
    where: {id: userId}
  })

  return <ProfileForm handleAction={handleAction} user={user} />;
}
