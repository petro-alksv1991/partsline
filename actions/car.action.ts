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

export async function getCarsByVehicle(params: GetCarsByVehicleInput) {
  const log = logger.child({ action: 'getCarsByVehicle' });
  const validate = getCarsByVehicleSchema.safeParse(params);

  if (!validate.success) {
    const error = validate.error.issues[0]?.message ?? 'Невалідні дані';
    log.error({ error, params }, 'Validation failed');
    return StatusAction.error(error);
  }

  const { brand, modelGeneration, yearFrom, yearTo, engineCode } = validate.data;
  log.info({ params: { brand, modelGeneration, yearFrom, yearTo, engineCode } }, 'Fetch cars');

  try {
    const cars = await prisma.car.findMany({
      where: {
        brand: { equals: brand, mode: 'insensitive' },
        //modelGeneration: { equals: modelGeneration, mode: 'insensitive' },
        yearFrom: { equals: yearFrom, mode: 'insensitive' },
        yearTo: { equals: yearTo, mode: 'insensitive' },
        //engineCode: { equals: engineCode, mode: 'insensitive' },
      },
      include: { fluidSpecs: true },
      orderBy: { id: 'asc' },
    });

    log.info({ result: { count: cars.length } }, 'Cars fetched');
    return StatusAction.success('Авто знайдено', cars);
  } catch (error) {
    const { message } = HandleError.handlePrismaError(error);
    log.error({ error, params: { brand, modelGeneration, yearFrom, yearTo, engineCode } }, message);
    return StatusAction.error(message);
  }
}
