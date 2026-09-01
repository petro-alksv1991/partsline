// app/admin/users/[id]/page.tsx
import Link from "next/link";
import UserForm from "../UserForm";
import { PasswordUtils } from "@/utils/common/password.utils";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import * as z from "zod";
import bcrypt from "bcryptjs";
import { Role, User } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { HandleError } from "@/utils/common/handle-error.utils";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";
import { StatusAction } from "@/utils/common/status-action.utils";
import logger from "@/lib/logger";

const schema = z.object({
  lastName: z.string({ message: "Поле прізвище обовязкове" }).trim(),
  firstName: z.string({ message: "Поле імя обовязкове" }).trim(),
  phone: z.string().optional(),
  email: z
    .string({ message: "Поле пошта обовязкове" })
    .email({ message: "Введіть коректну пошту" }),
  role: z.string({ message: "Поле роль обовязкове" }),
  password: z.string({ message: "Пароль обовязковий" }),
});

export default async function EditUserPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const userId = params?.id;
  if (!userId) notFound();

  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) notFound();

  const password = PasswordUtils.generatePassword();

  async function updateUser(formData: FormData) {
    "use server";

    const auth = await guardAdminMutation();
    if (isAdminUnauthorized(auth)) return auth;

    const lastName = String(formData.get("userLastName"));
    const firstName = String(formData.get("userFirstName"));
    const phone = String(formData.get("userPhone")) || undefined;
    const email = String(formData.get("userEmail"));
    const role = formData.get("userRole") as Role;
    const password = String(formData.get("userPassword")) || undefined;

    const validate = schema.safeParse({
      lastName,
      firstName,
      phone,
      email,
      role,
      password,
    });

    if (!validate.success) {
      const message = validate?.error?.issues[0]?.message;
      logger.warn({ userId, email, role, message }, "updateUser: validation failed");
      return {
        status: "ERROR",
        message,
      };
    }

    logger.info({ userId, email, role, firstName, lastName }, "updateUser: updating user");
    try {
      const passwordHash = await bcrypt.hash(password, 12);
      const data = {
        lastName,
        firstName,
        phone,
        email,
        role,
        passwordHash:
          password && password !== "null" ? passwordHash : undefined,
      };

      await prisma.user.update({
        where: { id: userId },
        data,
      });
      logger.info({ userId, email, role }, "updateUser: user updated successfully");
    } catch (e) {
      const message = HandleError.handlePrismaError(e).message;
      logger.error({ userId, email, role, err: e, message }, "updateUser: failed to update user");
      return {
        status: "ERROR",
        message,
      };
    }

    revalidatePath("/admin/users");
    return StatusAction.success("Користувача оновлено");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Редагувати користувача</h1>
        <Link
          href="/admin/users"
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку користувачів
        </Link>
      </div>
      <UserForm handleAction={updateUser} password={password} user={user} />
    </div>
  );
}
