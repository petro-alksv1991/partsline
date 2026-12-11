import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { PriceUtils } from '@/utils/common/price.utils';
import { prisma } from '@/lib/prisma';

const NO_STORE = { 'Cache-Control': 'no-store' };

export function ok<T extends object>(data: T, init?: { status?: number }) {
  return NextResponse.json({ ok: true, ...data }, { status: init?.status ?? 200, headers: NO_STORE });
}

export function fail(error: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error, ...extra }, { status, headers: NO_STORE });
}

export function unauthorized() {
  return fail('Veuillez vous connecter.', 401);
}

export function errorMessage(e: unknown, fallback = 'Erreur serveur') {
  return e instanceof Error ? e.message : fallback;
}

/** Decimal → number, Date лишається датою (JSON серіалізує в ISO). */
export function plain<T>(value: T): T {
  return PriceUtils.transformDecimal(value) as T;
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

export async function discountPercent(): Promise<number> {
  const discount = await prisma.discount.findFirst();
  return discount?.percent ?? 0;
}

export function isDecimal(value: unknown): value is Prisma.Decimal {
  return value instanceof Prisma.Decimal;
}
