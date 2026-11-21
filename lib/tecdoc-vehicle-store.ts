/**
 * Дані авто TecDoc у БД (TecdocVehicle): деталі та OEM-набір за kType.
 * Записане один раз не перезбирається.
 */
import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import type { RawArticleOems, VehicleDetails } from './tecdoc';

/** undefined — деталі ще не завантажені; null — TecDoc не знає авто. */
export async function readStoredDetails(kType: number): Promise<VehicleDetails | null | undefined> {
  const row = await prisma.tecdocVehicle.findUnique({
    where: { kType },
    select: { details: true, detailsAt: true },
  });
  if (!row?.detailsAt) return undefined;
  return (row.details as unknown as VehicleDetails | null) ?? null;
}

export async function storeDetails(
  kType: number,
  details: VehicleDetails | null,
  raw: Record<string, unknown> | null,
): Promise<void> {
  const data = {
    details: details ? (details as unknown as Prisma.InputJsonObject) : Prisma.DbNull,
    detailsRaw: raw ? (raw as Prisma.InputJsonObject) : Prisma.DbNull,
    detailsAt: new Date(),
  };
  await prisma.tecdocVehicle.upsert({
    where: { kType },
    update: data,
    create: { kType, ...data },
  });
}

/** null — набір ще не зібрано. */
export async function readStoredOems(kType: number): Promise<string[] | null> {
  const row = await prisma.tecdocVehicle.findUnique({
    where: { kType },
    select: { oemNumbers: true, oemAt: true },
  });
  return row?.oemAt ? row.oemNumbers : null;
}

export async function storeOems(kType: number, numbers: string[]): Promise<void> {
  const data = { oemNumbers: numbers, oemAt: new Date() };
  await prisma.tecdocVehicle.upsert({
    where: { kType },
    update: data,
    create: { kType, ...data },
  });
}

/** Окремо від storeOems: збій запису великого архіву не повинен губити набір для підбору. */
export async function storeOemRaw(kType: number, raw: RawArticleOems[]): Promise<void> {
  await prisma.tecdocVehicle.update({
    where: { kType },
    data: { oemRaw: raw as unknown as Prisma.InputJsonArray },
  });
}
