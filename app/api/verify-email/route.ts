import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token");
  if (!token) return NextResponse.json({  status:"ERROR", message: "Invalid token" }, { status: 400 });

  const record = await prisma.emailVerificationToken.findUnique({
    where: { token },
  });

  if (!record) {
    return NextResponse.json({  status:"ERROR",  message: "Token not found" }, { status: 400 });
  }

  if (record.expiresAt < new Date()) {
    return NextResponse.json({ status:"ERROR", message: "Token expired" }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: record.userId },
    data: { verified: true },
  });

  await prisma.emailVerificationToken.delete({
    where: { token },
  });
  

  return NextResponse.json({ status:"SUCCESS", message:"Succès" }, { status: 200 });
}