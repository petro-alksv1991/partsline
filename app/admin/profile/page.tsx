import ProfileForm from "./ProfileForm";
import { prisma } from "@/lib/prisma";
import * as z from "zod";
import bcrypt from "bcrypt";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";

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

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/admin/login");

  const email = formData.get("profile-username") || undefined;
  const password = formData.get("profile-password") || undefined;
  const confirmPassword = formData.get("profile-confirm-password") || undefined;

  const result = schema.safeParse({
    email,
    password,
    confirmPassword,
  });

  if (!result.success) {
    return {
      status: "ERROR",
      message: result?.error?.issues[0]?.message,
    };
  }

  const userId:string =  session.user.id;
  const passwordHash = await bcrypt.hash(password, 12);

   try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        email: String(email),
        passwordHash,
      },
    });
    
    return {
      status:"SUCCESS",
      message:"Логін і пароль успішно оновлено"
    }
  } catch (e) {
    const message = e?.message? e?.message :'Не вдалося оновити логін і пароль пароль'
    return {
      status: "ERROR",
      message
    };
  }
}

export default async function Profile() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/admin/login");
  
  const userId: string =  session.user.id;
  const user = await prisma.user.findUnique({
    where: {id: userId}
  })

  return <ProfileForm handleAction={handleAction} user={user} />;
}
