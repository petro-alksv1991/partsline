import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import crypto from "node:crypto";
import { EmailUtils } from "@/utils/common/email.utils";
import logger from "@/lib/logger";

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/reset-password-request' });
  try {
    const { email } = await req.json();
    log.info({ params: { email } }, 'Reset password request');

    if (!email) {
      log.error({ error: 'Missing email' }, 'Validation failed');
      return NextResponse.json({ message: "Adresse électronique requise" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      log.info({ result: { ok: true, userFound: false } }, 'Reset password request skipped (user not found)');
      return NextResponse.json({ ok: true });
    }

    const token = crypto.randomBytes(32).toString("hex");
    const expires = new Date(Date.now() + 1000 * 60 * 30); // 30 min

    await prisma.passwordResetToken.create({
      data: { token, userId: user.id, expires },
    });

    await EmailUtils.sendRestPasswordRequest(email, token);

    log.info({ result: { ok: true, email } }, 'Reset password email sent');
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    log.error({ error: e?.message }, 'Reset password request failed');
    return NextResponse.json({ message: "Server error" }, { status: 500 });
  }
}
