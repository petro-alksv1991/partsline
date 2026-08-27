'use server';

import { prisma } from '@/lib/prisma';
import { HandleError } from '@/utils/common/handle-error.utils';
import { StatusAction } from '@/utils/common/status-action.utils';
import logger from '@/lib/logger';
import { guardAdminMutation, isAdminUnauthorized } from '@/lib/auth';
import { PAGE_SIZE } from '@/utils/app-constants';
import type { Car, FluidSpec, Prisma } from '@prisma/client';
import { FluidType } from '@prisma/client';
import {
  fluidSpecFormSchema,
  type FluidSpecFormValues,
} from '@/validators/oil.schema';

export type FluidSpecWithCar = FluidSpec & { car: Car };

export type FluidSpecsData = {
  items: FluidSpecWithCar[];
  total: number;
  totalPages: number;
  pageSize: number;
};

function emptyToNull(value?: string) {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

function toViscosities(viscosity1: string, viscosity2?: string) {
  const first = viscosity1.trim();
  const second = viscosity2?.trim() ?? '';
  return second ? [first, second] : [first];
}

function toCarData(values: FluidSpecFormValues) {
  return {
    brand: values.brand,
    model: values.model,
    engineCode: emptyToNull(values.engineCode),
    generation: emptyToNull(values.generation),
    yearFrom: emptyToNull(values.yearFrom),
    yearTo: emptyToNull(values.yearTo),
  };
}

function toFluidSpecData(values: FluidSpecFormValues) {
  return {
    volumeFrom: emptyToNull(values.volumeFrom),
    volumeTo: emptyToNull(values.volumeTo),
    viscosities: toViscosities(values.viscosity1, values.viscosity2),
  };
}

export async function getFluidSpecs(
  page: number,
  search?: string,
): Promise<FluidSpecsData> {
  const log = logger.child({ action: 'getFluidSpecs' });
  const safePage = Math.max(1, page);
  const q = search?.trim() ?? '';
  log.info({ params: { page: safePage, search: q } }, 'Fetch fluid specs');

  const where: Prisma.FluidSpecWhereInput = {
    fluidType: FluidType.OIL,
    ...(q
      ? {
          car: {
            OR: [
              { brand: { contains: q, mode: 'insensitive' } },
              { model: { contains: q, mode: 'insensitive' } },
              { engineCode: { contains: q, mode: 'insensitive' } },
            ],
          },
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.fluidSpec.findMany({
      where,
      include: { car: true },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: PAGE_SIZE,
      skip: (safePage - 1) * PAGE_SIZE,
    }),
    prisma.fluidSpec.count({ where }),
  ]);

  log.info({ result: { total, page: safePage } }, 'Fluid specs fetched');

  return {
    items,
    total,
    totalPages: Math.ceil(total / PAGE_SIZE),
    pageSize: PAGE_SIZE,
  };
}

export async function getFluidSpecById(id: number) {
  return prisma.fluidSpec.findUnique({
    where: { id },
    include: { car: true },
  });
}

export async function createFluidSpec(data: FluidSpecFormValues) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'createFluidSpec' });

  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'createFluidSpec');
    return auth;
  }

  const validate = fluidSpecFormSchema.safeParse(data);

  if (!validate.success) {
    const error = validate.error.issues[0]?.message;
    log.error({ error, params: { data } }, 'Validation failed');
    return StatusAction.error(error);
  }

  const values = validate.data;
  log.info({ params: { brand: values.brand, model: values.model } }, 'Create fluid spec');

  try {
    await prisma.fluidSpec.create({
      data: {
        fluidType: FluidType.OIL,
        ...toFluidSpecData(values),
        car: { create: toCarData(values) },
      },
    });

    log.info('Fluid spec created');
    return StatusAction.success('Запис створено');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { data } }, 'Create fluid spec failed');
    return StatusAction.error(message);
  }
}

export async function updateFluidSpec(id: number, data: FluidSpecFormValues) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'updateFluidSpec' });

  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'updateFluidSpec');
    return auth;
  }

  const validate = fluidSpecFormSchema.safeParse(data);

  if (!validate.success) {
    const error = validate.error.issues[0]?.message;
    log.error({ error, params: { id, data } }, 'Validation failed');
    return StatusAction.error(error);
  }

  const values = validate.data;
  log.info({ params: { id } }, 'Update fluid spec');

  try {
    const existing = await prisma.fluidSpec.findUnique({
      where: { id },
      select: { carId: true },
    });

    if (!existing) {
      return StatusAction.error('Запис не знайдено');
    }

    await prisma.$transaction([
      prisma.car.update({
        where: { id: existing.carId },
        data: toCarData(values),
      }),
      prisma.fluidSpec.update({
        where: { id },
        data: toFluidSpecData(values),
      }),
    ]);

    log.info({ result: { id } }, 'Fluid spec updated');
    return StatusAction.success('Запис оновлено');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id } }, 'Update fluid spec failed');
    return StatusAction.error(message);
  }
}

export async function deleteFluidSpec(id: number) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'deleteFluidSpec' });

  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'deleteFluidSpec');
    return auth;
  }

  log.info({ params: { id } }, 'Delete fluid spec');

  try {
    await prisma.fluidSpec.delete({ where: { id } });
    log.info({ result: { id } }, 'Fluid spec deleted');
    return StatusAction.success('Запис успішно видалено');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id } }, 'Delete fluid spec failed');
    return StatusAction.error(message);
  }
}
