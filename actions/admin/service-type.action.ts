'use server';

import { prisma } from '@/lib/prisma';
import { HandleError } from '@/utils/common/handle-error.utils';
import { StatusAction } from '@/utils/common/status-action.utils';
import logger from '@/lib/logger';
import { guardAdminMutation, isAdminUnauthorized } from '@/lib/auth';
import { PAGE_SIZE } from '@/utils/app-constants';
import type { Prisma, ServiceType } from '@prisma/client';
import {
  serviceTypeSchema,
  type ServiceTypeFormValues,
} from '@/validators/service-type.schema';
import { deleteServiceTypeFile, serviceTypeFileKey } from '@/lib/service-type-file';

export type ServiceTypesData = {
  items: ServiceType[];
  total: number;
  totalPages: number;
  pageSize: number;
};

export async function getServiceTypes(
  page: number,
  search?: string,
): Promise<ServiceTypesData> {
  const log = logger.child({ action: 'getServiceTypes' });
  const q = search?.trim() ?? '';
  log.info({ params: { page, search: q } }, 'Fetch service types');

  const where: Prisma.ServiceTypeWhereInput = q
    ? { name: { contains: q, mode: 'insensitive' } }
    : {};

  const [items, total] = await Promise.all([
    prisma.serviceType.findMany({
      where,
      orderBy: [{ sort: 'asc' }, { name: 'asc' }],
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.serviceType.count({ where }),
  ]);

  log.info({ result: { total, page } }, 'Service types fetched');

  return {
    items,
    total,
    totalPages: Math.ceil(total / PAGE_SIZE),
    pageSize: PAGE_SIZE,
  };
}

const INVALID_FILE = Symbol('invalid-service-type-file');

function resolveFileUrl(fileUrl: string | null | undefined): string | null | typeof INVALID_FILE {
  const value = fileUrl?.trim() || null;
  if (!value) return null;
  return serviceTypeFileKey(value) ? value : INVALID_FILE;
}

export async function getServiceTypeById(id: number) {
  return prisma.serviceType.findUnique({ where: { id } });
}

export async function createServiceType(data: ServiceTypeFormValues) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'createServiceType' });

  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'createServiceType');
    return auth;
  }

  const validate = serviceTypeSchema.safeParse(data);

  if (!validate.success) {
    const error = validate.error.issues[0]?.message;
    log.error({ error, params: { data } }, 'Validation failed');
    return StatusAction.error(error);
  }

  const { name, duration, sort } = validate.data;
  const fileUrl = resolveFileUrl(validate.data.fileUrl);
  if (fileUrl === INVALID_FILE) {
    return StatusAction.error('Некоректний файл');
  }
  log.info({ params: { name, duration, sort, fileUrl } }, 'Create service type');

  try {
    await prisma.serviceType.create({
      data: { name, duration, sort, fileUrl },
    });
    log.info({ result: { name } }, 'Service type created');
    return StatusAction.success('Тип послуги створено');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { name } }, 'Create service type failed');
    return StatusAction.error(message);
  }
}

export async function updateServiceType(id: number, data: ServiceTypeFormValues) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'updateServiceType' });

  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'updateServiceType');
    return auth;
  }

  const validate = serviceTypeSchema.safeParse(data);

  if (!validate.success) {
    const error = validate.error.issues[0]?.message;
    log.error({ error, params: { id, data } }, 'Validation failed');
    return StatusAction.error(error);
  }

  const { name, duration, sort } = validate.data;
  const fileUrl = resolveFileUrl(validate.data.fileUrl);
  if (fileUrl === INVALID_FILE) {
    return StatusAction.error('Некоректний файл');
  }
  log.info({ params: { id, name, duration, sort, fileUrl } }, 'Update service type');

  try {
    const previous = await prisma.serviceType.findUnique({
      where: { id },
      select: { fileUrl: true },
    });
    await prisma.serviceType.update({
      where: { id },
      data: { name, duration, sort, fileUrl },
    });
    if (previous?.fileUrl && previous.fileUrl !== fileUrl) {
      await deleteServiceTypeFile(previous.fileUrl);
    }
    log.info({ result: { id } }, 'Service type updated');
    return StatusAction.success('Тип послуги оновлено');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id } }, 'Update service type failed');
    return StatusAction.error(message);
  }
}

export async function deleteServiceType(id: number) {
  const auth = await guardAdminMutation();
  const log = logger.child({ action: 'deleteServiceType' });

  if (isAdminUnauthorized(auth)) {
    log.error({ error: 'Unauthorized' }, 'deleteServiceType');
    return auth;
  }

  log.info({ params: { id } }, 'Delete service type');

  try {
    const deleted = await prisma.serviceType.delete({ where: { id } });
    await deleteServiceTypeFile(deleted.fileUrl);
    log.info({ result: { id } }, 'Service type deleted');
    return StatusAction.success('Тип послуги успішно видалено');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id } }, 'Delete service type failed');
    return StatusAction.error(message);
  }
}
