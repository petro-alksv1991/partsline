'use server';

import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import type { Car, FluidSpec } from '@prisma/client';
import { HandleError } from '@/utils/common/handle-error.utils';
import { StatusAction } from '@/utils/common/status-action.utils';
import {
  getCarsByVehicleSchema,
  type GetCarsByVehicleInput,
} from '@/validators/car.schema';

export type CarWithFluidSpecs = Car & { fluidSpecs: FluidSpec[] };

export async function getCarsByVehicle(params: GetCarsByVehicleInput): Promise<CarWithFluidSpecs | null> {
  const log = logger.child({ action: 'getCarsByVehicle' });
  const validate = getCarsByVehicleSchema.safeParse(params);

  if (!validate.success) {
    const error = validate.error.issues[0]?.message ?? 'Невалідні дані';
    log.error({ error, params }, 'Validation failed');
    return null
  }

  const { brand, yearFrom, engineCode } = validate.data;
  log.info({ params: { brand, yearFrom, engineCode } }, 'Fetch cars');

  const codeEngineWithoutSpaces = engineCode?.replace(/\s+/g, '') || '';
  try {
    const cars = await prisma.car.findFirst({
      where: {
        brand: { equals: brand, mode: 'insensitive' },
        yearFrom: { equals: yearFrom, mode: 'insensitive' },
        OR: [
          { engineCode: { equals: engineCode, mode: 'insensitive' } },
          { engineCode: { equals: codeEngineWithoutSpaces, mode: 'insensitive' } },
        ],
      },
      include: { fluidSpecs: true },
    });

    log.info({ result: cars?.id }, 'Cars fetched');
    return cars;
  } catch (error) {
    const { message } = HandleError.handlePrismaError(error);
    log.error({ error, params: { brand, yearFrom, engineCode } }, message);
    return null;
  }
}