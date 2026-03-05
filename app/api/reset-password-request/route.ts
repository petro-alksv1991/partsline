import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import crypto from "crypto";
import { EmailUtils } from "@/utils/email.utils";

export async function POST(req: Request) {
  const { email } = await req.json();

  if (!email) {
    return NextResponse.json({ message: "Adresse électronique requise" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    // Не розкриваємо, що email не існує
    return NextResponse.json({ ok: true });
  }

  // Генеруємо токен
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 1000 * 60 * 30); // 30 хв

  // Сховище токена
  await prisma.passwordResetToken.create({
    data: {
      token,
      userId: user.id,
      expires,
    },
  });


  await EmailUtils.sendRestPasswordRequest(email, token);

  return NextResponse.json({ ok: true });
}