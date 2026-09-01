'use server';

import { prisma } from '@/lib/prisma';
import { HandleError } from '@/utils/common/handle-error.utils';
import { StatusAction } from '@/utils/common/status-action.utils';
import logger from '@/lib/logger';
import { guardAdminMutation, isAdminUnauthorized } from '@/lib/auth';
import { PAGE_SIZE } from '@/utils/app-constants';
import { FluidType, Prisma, type Car, type FluidSpec } from '@prisma/client';
import {
  fluidSpecFormSchema,
  type FluidSpecFormValues,
} from '@/validators/oil.schema';

export type FluidSpecWithCar = FluidSpec & { car: Car };

export type OilListItem = {
  car: Car;
  fluidSpec: FluidSpec | null;
};

export type FluidSpecsData = {
  items: OilListItem[];
  total: number;
  totalPages: number;
  pageSize: number;
};

function carSearchSql(q: string): Prisma.Sql {
  if (!q) return Prisma.empty;
  const pattern = `%${q}%`;
  return Prisma.sql`AND (
    c.brand ILIKE ${pattern}
    OR c.model ILIKE ${pattern}
    OR c."engineCode" ILIKE ${pattern}
  )`;
}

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

  const searchSql = carSearchSql(q);
  const skip = (safePage - 1) * PAGE_SIZE;

  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<Array<{ specId: number | null; carId: number }>>(Prisma.sql`
      SELECT "specId", "carId" FROM (
        SELECT fs.id AS "specId", fs."carId" AS "carId", fs."updatedAt" AS "sortAt"
        FROM "FluidSpec" fs
        INNER JOIN "Car" c ON c.id = fs."carId"
        WHERE fs."fluidType" = 'OIL'::"FluidType"
        ${searchSql}

        UNION ALL

        SELECT NULL::integer AS "specId", c.id AS "carId", TIMESTAMP '1970-01-01' AS "sortAt"
        FROM "Car" c
        WHERE NOT EXISTS (
          SELECT 1 FROM "FluidSpec" fs WHERE fs."carId" = c.id
        )
        ${searchSql}
      ) AS items
      ORDER BY "sortAt" DESC, "carId" DESC, "specId" DESC NULLS LAST
      LIMIT ${PAGE_SIZE}
      OFFSET ${skip}
    `),
    prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
      SELECT COUNT(*)::int AS count FROM (
        SELECT fs.id
        FROM "FluidSpec" fs
        INNER JOIN "Car" c ON c.id = fs."carId"
        WHERE fs."fluidType" = 'OIL'::"FluidType"
        ${searchSql}

        UNION ALL

        SELECT c.id
        FROM "Car" c
        WHERE NOT EXISTS (
          SELECT 1 FROM "FluidSpec" fs WHERE fs."carId" = c.id
        )
        ${searchSql}
      ) AS items
    `),
  ]);

  const specIds = [
    ...new Set(
      rows
        .map((row) => row.specId)
        .filter((id): id is number => id != null),
    ),
  ];
  const unmatchedCarIds = [
    ...new Set(
      rows.filter((row) => row.specId == null).map((row) => row.carId),
    ),
  ];

  const [specs, unmatchedCars] = await Promise.all([
    specIds.length
      ? prisma.fluidSpec.findMany({
          where: { id: { in: specIds } },
          include: { car: true },
        })
      : Promise.resolve([] as FluidSpecWithCar[]),
    unmatchedCarIds.length
      ? prisma.car.findMany({ where: { id: { in: unmatchedCarIds } } })
      : Promise.resolve([] as Car[]),
  ]);

  const specById = new Map(specs.map((spec) => [spec.id, spec]));
  const carById = new Map(unmatchedCars.map((car) => [car.id, car]));

  const items: OilListItem[] = [];
  for (const row of rows) {
    if (row.specId != null) {
      const spec = specById.get(row.specId);
      if (spec) items.push({ car: spec.car, fluidSpec: spec });
      continue;
    }

    const car = carById.get(row.carId);
    if (car) items.push({ car, fluidSpec: null });
  }

  const total = countRows[0]?.count ?? 0;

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

export async function getCarById(id: number) {
  return prisma.car.findUnique({ where: { id } });
}

export async function createFluidSpec(data: FluidSpecFormValues, carId?: number) {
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
  log.info(
    { params: { brand: values.brand, model: values.model, carId } },
    'Create fluid spec',
  );

  try {
    if (carId != null) {
      const existingCar = await prisma.car.findUnique({
        where: { id: carId },
        select: { id: true },
      });

      if (!existingCar) {
        return StatusAction.error('Автомобіль не знайдено');
      }

      await prisma.$transaction([
        prisma.car.update({
          where: { id: carId },
          data: toCarData(values),
        }),
        prisma.fluidSpec.create({
          data: {
            fluidType: FluidType.OIL,
            carId,
            ...toFluidSpecData(values),
          },
        }),
      ]);
    } else {
      await prisma.fluidSpec.create({
        data: {
          fluidType: FluidType.OIL,
          ...toFluidSpecData(values),
          car: { create: toCarData(values) },
        },
      });
    }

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

export async function deleteCar(id: number) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'deleteCar' });

  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'deleteCar');
    return auth;
  }

  log.info({ params: { id } }, 'Delete car');

  try {
    await prisma.car.delete({ where: { id } });
    log.info({ result: { id } }, 'Car deleted');
    return StatusAction.success('Запис успішно видалено');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id } }, 'Delete car failed');
    return StatusAction.error(message);
  }
}
