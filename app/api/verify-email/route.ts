import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import logger from "@/lib/logger";

export async function GET(req: Request) {
  const log = logger.child({ handler: 'GET /api/verify-email' });
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token");

  log.info({ params: { hasToken: !!token } }, 'Verify email');

  if (!token) {
    log.error({ error: 'Missing token' }, 'Validation failed');
    return NextResponse.json({ status: "ERROR", message: "Invalid token" }, { status: 400 });
  }

  try {
    const record = await prisma.emailVerificationToken.findUnique({ where: { token } });

    if (!record) {
      log.error({ error: 'Token not found' }, 'Email verification failed');
      return NextResponse.json({ status: "ERROR", message: "Token not found" }, { status: 400 });
    }

    if (record.expiresAt < new Date()) {
      log.error({ error: 'Token expired', params: { userId: record.userId } }, 'Email verification failed');
      return NextResponse.json({ status: "ERROR", message: "Token expired" }, { status: 400 });
    }

    await prisma.user.update({
      where: { id: record.userId },
      data: { verified: true },
    });

    await prisma.emailVerificationToken.delete({ where: { token } });

    log.info({ result: { userId: record.userId, verified: true } }, 'Email verified');
    return NextResponse.json({ status: "SUCCESS", message: "Succès" }, { status: 200 });
  } catch (e: any) {
    log.error({ error: e?.message }, 'Email verification failed');
    return NextResponse.json({ status: "ERROR", message: "Server error" }, { status: 500 });
  }
}
