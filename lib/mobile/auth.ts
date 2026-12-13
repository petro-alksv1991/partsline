// Авторизація мобільного додатку.
// Сайт працює через cookie next-auth (JWT). Додаток надсилає `Authorization: Bearer <token>`.
// Токени зберігаються в наявній таблиці Session: у полі token лежить SHA-256 від токена,
// сам токен знає лише пристрій.
import { createHash, randomBytes } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { Role, type User } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export const MOBILE_SESSION_DAYS = 60;
const TOKEN_PREFIX = 'plm_';

export type MobileUser = Pick<
  User,
  'id' | 'email' | 'role' | 'firstName' | 'lastName' | 'phone' | 'companyName' | 'vatNumber' | 'verified'
>;

const USER_SELECT = {
  id: true,
  email: true,
  role: true,
  firstName: true,
  lastName: true,
  phone: true,
  companyName: true,
  vatNumber: true,
  verified: true,
} as const;

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function bearer(req: NextRequest | Request): string | null {
  const header = req.headers.get('authorization') ?? '';
  const match = header.match(/^Bearer\s+(\S+)$/i);
  if (!match) return null;
  const token = match[1];
  if (!token.startsWith(TOKEN_PREFIX) || token.length > 200) return null;
  return token;
}

export async function createMobileSession(userId: string) {
  const token = TOKEN_PREFIX + randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + MOBILE_SESSION_DAYS * 24 * 60 * 60 * 1000);
  await prisma.session.create({ data: { token: hashToken(token), userId, expiresAt } });
  return { token, expiresAt };
}

export async function deleteMobileSession(req: NextRequest | Request) {
  const token = bearer(req);
  if (!token) return;
  await prisma.session.deleteMany({ where: { token: hashToken(token) } });
}

/** Користувач за Bearer-токеном або null (гість). */
export async function getMobileUser(req: NextRequest | Request): Promise<MobileUser | null> {
  const token = bearer(req);
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { token: hashToken(token) },
    select: { id: true, expiresAt: true, user: { select: USER_SELECT } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) {
    prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  return session.user;
}

export function roleOf(user: MobileUser | null): Role {
  return user?.role ?? Role.USER;
}

export function publicUser(user: MobileUser) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    companyName: user.companyName,
    vatNumber: user.vatNumber,
  };
}
