import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import logger from "@/lib/logger";

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/reset-password' });
  try {
    const { token, password } = await req.json();
    log.info({}, 'Reset password');

    if (!token || !password) {
      log.error({ error: 'Missing token or password' }, 'Validation failed');
      return NextResponse.json({ message: "Missing fields" }, { status: 400 });
    }

    const record = await prisma.passwordResetToken.findUnique({ where: { token } });

    if (!record || record.expires < new Date()) {
      log.error({ error: 'Invalid or expired token' }, 'Reset password failed');
      return NextResponse.json({ message: "Invalid or expired token" }, { status: 400 });
    }

    const hashed = await bcrypt.hash(password, 12);

    await prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash: hashed },
    });

    await prisma.passwordResetToken.delete({ where: { token } });

    log.info({ result: { userId: record.userId, status: 'SUCCESS' } }, 'Password reset success');
    return NextResponse.json({ status: "SUCCESS" });
  } catch (e: any) {
    log.error({ error: e?.message }, 'Reset password failed');
    return NextResponse.json({ message: "Server error" }, { status: 500 });
  }
}
