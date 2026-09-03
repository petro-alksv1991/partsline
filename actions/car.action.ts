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

/** Рівні точності збігу коду двигуна; частковий збіг використовується лише за відсутності точнішого. */
const ENGINE_MATCH = {
  none: 0,
  partialCode: 1,
  mainCode: 2,
  exact: 3,
} as const;

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function normalizeEngineCode(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

function countSharedTokens(inputTokens: string[], candidateTokens: string[]): number {
  const candidate = new Set(candidateTokens);
  return inputTokens.filter((token) => candidate.has(token)).length;
}

function hasSameTokens(a: string[], b: string[]): boolean {
  return a.length > 0 && a.length === b.length && [...a].sort().join(' ') === [...b].sort().join(' ');
}

/**
 * Код з БД є частиною шуканого: "M9T" для входу "M9T 716" або "DV5RC" для входу "YHZ (DV5RC)".
 * Суто числові залишки, як "716", збігом не вважаються — вони не ідентифікують двигун.
 */
function isPartOfEngineCode(candidateTokens: string[], inputTokens: string[]): boolean {
  const input = new Set(inputTokens);

  return (
    candidateTokens.length > 0 &&
    candidateTokens.every((token) => input.has(token)) &&
    candidateTokens.some((token) => /\p{L}/u.test(token))
  );
}

type EngineCodeParts = {
  normalized: string;
  /** Основний код двигуна, для "YHZ (DV5RC)" це "YHZ". */
  mainTokens: string[];
  /** Усі частини коду, включно з дужками; за ними шукаються часткові збіги. */
  allTokens: string[];
};

function splitEngineCode(engineCode: string): EngineCodeParts {
  const mainTokens = tokenize(engineCode.replace(/\([^)]*\)/g, ' '));
  const allTokens = tokenize(engineCode);

  return {
    normalized: normalizeEngineCode(engineCode),
    mainTokens: mainTokens.length ? mainTokens : allTokens,
    allTokens,
  };
}

function rankEngineMatch(carEngineCode: string | null, input: EngineCodeParts): number {
  if (!carEngineCode) return ENGINE_MATCH.none;

  const carTokens = tokenize(carEngineCode);

  if (normalizeEngineCode(carEngineCode) === input.normalized) return ENGINE_MATCH.exact;
  if (hasSameTokens(carTokens, input.mainTokens)) return ENGINE_MATCH.mainCode;
  if (isPartOfEngineCode(carTokens, input.allTokens)) return ENGINE_MATCH.partialCode;

  return ENGINE_MATCH.none;
}

/** Роки з БД, що не старіші за шуканий з допуском, мають пріоритет; далі — найближчі старіші. */
function rankYear(carYearFrom: string | null, yearFrom: number): number {
  const year = Number(carYearFrom);
  const minYear = yearFrom - YEAR_TOLERANCE;

  if (!Number.isFinite(yearFrom)) return 0;
  if (carYearFrom === null || !Number.isFinite(year)) return UNMATCHED_YEAR_RANK * 2;
  return year >= minYear ? year - minYear : UNMATCHED_YEAR_RANK + (minYear - year);
}

type MatchContext = {
  modelTokens: string[];
  engineCode: EngineCodeParts;
  yearFrom: number;
};

/**
 * Машина підходить лише тоді, коли збігається код двигуна (повністю або частково) і назва моделі
 * має спільну частину. Порівняння йде цілими частинами назви, тому "308" і "3008" — різні моделі.
 */
function pickBestCar(cars: CarWithFluidSpecs[], context: MatchContext): CarWithFluidSpecs | null {
  // Сортування стабільне, тож при однакових балах і році береться перший знайдений запис.
  const [best] = cars
    .map((car) => ({
      car,
      engineRank: rankEngineMatch(car.engineCode, context.engineCode),
      modelScore: countSharedTokens(context.modelTokens, tokenize(car.model)),
      yearRank: rankYear(car.yearFrom, context.yearFrom),
    }))
    .filter(({ engineRank, modelScore }) => engineRank !== ENGINE_MATCH.none && modelScore > 0)
    .sort(
      (a, b) =>
        // Дублі одного авто можуть існувати без рідин, від них користі немає.
        Number(b.car.fluidSpecs.length > 0) - Number(a.car.fluidSpecs.length > 0) ||
        b.engineRank - a.engineRank ||
        b.modelScore - a.modelScore ||
        a.yearRank - b.yearRank,
    );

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

  const modelTokens = tokenize(model);
  const context: MatchContext = {
    modelTokens,
    engineCode: splitEngineCode(engineCode),
    yearFrom: Number(yearFrom),
  };

  try {
    // Запит лише звужує вибірку, остаточне рішення про збіг приймає pickBestCar.
    const where: Prisma.CarWhereInput = {
      brand: { equals: brand, mode: 'insensitive' },
      AND: [
        {
          OR: [
            { engineCode: { equals: engineCode, mode: 'insensitive' } },
            ...context.engineCode.allTokens.map((token) => ({
              engineCode: { contains: token, mode: 'insensitive' as const },
            })),
          ],
        },
        {
          OR: modelTokens.map((token) => ({
            model: { contains: token, mode: 'insensitive' as const },
          })),
        },
      ],
    };

    const candidates = await prisma.car.findMany({
      where,
      orderBy: { id: 'asc' },
      include: { fluidSpecs: true },
    });

    const cars = pickBestCar(candidates, context);

    log.info({ result: cars?.id, candidates: candidates.length }, 'Cars fetched');
    return cars;
  } catch (error) {
    const { message } = HandleError.handlePrismaError(error);
    log.error({ error, params: { brand, yearFrom, engineCode, model } }, message);
    return null;
  }
}