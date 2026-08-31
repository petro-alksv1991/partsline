'use server';

import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import type { Car, FluidSpec, Prisma } from '@prisma/client';
import { HandleError } from '@/utils/common/handle-error.utils';
import {
  getCarsByVehicleSchema,
  type GetCarsByVehicleInput,
} from '@/validators/car.schema';

export type CarWithFluidSpecs = Car & { fluidSpecs: FluidSpec[] };

const UNMATCHED_YEAR_RANK = 1_000_000;
/** Допуск у роках: для 2017 пошук починається з 2015. */
const YEAR_TOLERANCE = 2;

function tokenizeModel(model: string): string[] {
  return model
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function countSharedTokens(inputTokens: string[], candidateTokens: string[]): number {
  const candidate = new Set(candidateTokens);
  return inputTokens.filter((token) => candidate.has(token)).length;
}

/** Роки з БД, що не старіші за шуканий з допуском, мають пріоритет; далі — найближчі старіші. */
function rankYear(carYearFrom: string | null, yearFrom: number): number {
  const year = Number(carYearFrom);
  const minYear = yearFrom - YEAR_TOLERANCE;

  if (!Number.isFinite(yearFrom)) return 0;
  if (carYearFrom === null || !Number.isFinite(year)) return UNMATCHED_YEAR_RANK * 2;
  return year >= minYear ? year - minYear : UNMATCHED_YEAR_RANK + (minYear - year);
}

function pickBestCar(
  cars: CarWithFluidSpecs[],
  inputTokens: string[],
  yearFrom: number,
): CarWithFluidSpecs | null {
  // Сортування стабільне, тож при однакових балі та році береться перший знайдений запис.
  const [best] = cars
    .map((car) => ({
      car,
      score: countSharedTokens(inputTokens, tokenizeModel(car.model)),
      yearRank: rankYear(car.yearFrom, yearFrom),
    }))
    .sort((a, b) => b.score - a.score || a.yearRank - b.yearRank);

  return best?.car ?? null;
}

export async function getCarsByVehicle(params: GetCarsByVehicleInput): Promise<CarWithFluidSpecs | null> {
  const log = logger.child({ action: 'getCarsByVehicle' });
  const validate = getCarsByVehicleSchema.safeParse(params);

  if (!validate.success) {
    const error = validate.error.issues[0]?.message ?? 'Невалідні дані';
    log.error({ error, params }, 'Validation failed');
    return null
  }

  const { brand, yearFrom, engineCode, model } = validate.data;
  log.info({ params: { brand, yearFrom, engineCode, model } }, 'Fetch cars');

  const codeEngineWithoutSpaces = engineCode?.replace(/\s+/g, '') || '';
  const modelTokens = tokenizeModel(model);
  const modelOr = modelTokens.map((token) => ({
    model: { contains: token, mode: 'insensitive' as const },
  }));

  try {
    const where: Prisma.CarWhereInput = {
      brand: { equals: brand, mode: 'insensitive' },
      AND: [
        {
          OR: [
            { engineCode: { equals: engineCode, mode: 'insensitive' } },
            { engineCode: { equals: codeEngineWithoutSpaces, mode: 'insensitive' } },
          ],
        },
        ...(modelOr.length ? [{ OR: modelOr }] : []),
      ],
    };

    const candidates = await prisma.car.findMany({
      where,
      orderBy: { id: 'asc' },
      include: { fluidSpecs: true },
    });

    const cars = pickBestCar(candidates, modelTokens, Number(yearFrom));

    log.info({ result: cars?.id, candidates: candidates.length }, 'Cars fetched');
    return cars;
  } catch (error) {
    const { message } = HandleError.handlePrismaError(error);
    log.error({ error, params: { brand, yearFrom, engineCode, model } }, message);
    return null;
  }
}