import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcrypt";
import { Prisma } from "@prisma/client";
import crypto from "node:crypto";
import { registerSchema } from "@/validators/register.schema";
import { EmailUtils } from "@/utils/common/email.utils";
import logger from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/register' });
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? "Données invalides";
      log.error({ error: message, params: { email: body?.email } }, 'Validation failed');
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const { email, password, phone, firstName, lastName } = parsed.data;

    log.info({ params: { email, firstName, lastName } }, 'User registration');

    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) {
      log.error({ error: 'Email already exists', params: { email } }, 'Registration conflict');
      return NextResponse.json({ error: "Un utilisateur associé à cette adresse e-mail existe déjà." }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        phone,
        ...(firstName ? { firstName } : {}),
        ...(lastName ? { lastName } : {}),
      },
      select: { id: true, email: true },
    });

    const token = crypto.randomBytes(32).toString("hex");

    await prisma.emailVerificationToken.create({
      data: {
        token,
        userId: user.id,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24), // 24h
      },
    });

    await EmailUtils.sendVerifyEmail(email, token);

    log.info({ result: { userId: user.id, email: user.email } }, 'User registered');
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e: any) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2002") {
        log.error({ error: 'Email already used (P2002)' }, 'Registration conflict');
        return NextResponse.json({ error: "L'adresse électronique est déjà utilisée." }, { status: 409 });
      }
    }
    log.error({ error: e?.message }, 'Registration failed');
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
