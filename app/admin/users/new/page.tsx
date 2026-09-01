import Link from "next/link";
import UserForm from "../UserForm";
import * as z from "zod";
import { PasswordUtils } from "@/utils/common/password.utils";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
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

export default function NewUserPage() {
  async function handleAction(formData: FormData) {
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
      logger.warn({ email, role, message }, "handleAction [new user]: validation failed");
      return {
        status: "ERROR",
        message,
      };
    }

    logger.info({ email, role, firstName, lastName }, "handleAction [new user]: creating user");
    try {
      const passwordHash = await bcrypt.hash(password, 12);
      const created = await prisma.user.create({
        data: {
          lastName,
          firstName,
          phone,
          email,
          role,
          passwordHash,
          verified: true,
        },
      });
      logger.info({ userId: created.id, email, role }, "handleAction [new user]: user created successfully");
    } catch (e) {
      const message = HandleError.handlePrismaError(e).message;
      logger.error({ email, role, err: e, message }, "handleAction [new user]: failed to create user");
      return {
        status: "ERROR",
        message,
      };
    }

    revalidatePath("/admin/users");
    return StatusAction.success("Користувача створено");
  }

  const password = PasswordUtils.generatePassword();
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Додати користувача</h1>
        <Link
          href="/admin/users"
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку користувачів
        </Link>
      </div>
      <UserForm handleAction={handleAction} password={password} />
    </div>
  );
}
