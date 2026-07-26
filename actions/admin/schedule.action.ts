"use server";
import { prisma } from "@/lib/prisma";
import { Schedule } from "@prisma/client";
import { StatusAction } from "@/utils/common/status-action.utils";
import { z } from 'zod'
import { HandleError } from "@/utils/common/handle-error.utils";
import logger from "@/lib/logger";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";

const eventSchema = z.object({
  carNumber: z.string().min(1, 'Введіть номер машини'),
  name: z.string().min(1, "Введіть ім'я клієнта"),
  phone: z
    .string()
    .min(1, 'Введіть номер телефону')
    .regex(
      /^\+?[0-9\s\-().]{7,20}$/,
      'Невірний формат номера телефону'
    ),
  description: z.string(),
})

export async function getSchedules() {
  const log = logger.child({ action: 'getSchedules' });
  log.info('Fetching all schedules');
  return await prisma.schedule.findMany();
}

export async function createSchedule(data: Omit<Schedule, "id"| "serviceTypeId" | "status">) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'createSchedule' });
  log.info({ params: { carNumber: data.carNumber, name: data.name } }, 'Create schedule');

  const parsed = eventSchema.safeParse(data);

  if (!parsed.success) {
    const message = parsed.error.issues.map((e) => e.message).join(", ");
    log.error({ error: message }, 'Validation failed');
    return StatusAction.error(message);
  }

  try {
    const schedule = await prisma.schedule.create({
      data: {
        carNumber: data.carNumber,
        name: data.name,
        phone: data.phone,
        description: data.description,
        startDate: data.startDate,
        endDate: data.endDate,
      },
    });
    log.info({ result: { scheduleId: schedule.id } }, 'Schedule created');
    return StatusAction.success("Запис створено", schedule);
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message;
    log.error({ error: message }, 'Create schedule failed');
    return StatusAction.error(message);
  }
}

export async function updateSchedule(id: number, data: Omit<Schedule, "id"| "serviceTypeId" | "status">) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'updateSchedule' });
  log.info({ params: { scheduleId: id, carNumber: data.carNumber, name: data.name } }, 'Update schedule');

  const parsed = eventSchema.safeParse(data);
  if (!parsed.success) {
    const message = parsed.error.issues.map((e) => e.message).join(", ");
    log.error({ error: message, params: { scheduleId: id } }, 'Validation failed');
    return StatusAction.error(message);
  }

  try {
    const schedule = await prisma.schedule.update({
      where: { id },
      data: {
        carNumber: data.carNumber,
        name: data.name,
        phone: data.phone,
        description: data.description,
        startDate: data.startDate,
        endDate: data.endDate,
      },
    });
    log.info({ result: { scheduleId: schedule.id } }, 'Schedule updated');
    return StatusAction.success("Запис оновлено", schedule);
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message;
    log.error({ error: message, params: { scheduleId: id } }, 'Update schedule failed');
    return StatusAction.error(message);
  }
}

export async function deleteSchedule(id: number) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'deleteSchedule' });
  log.info({ params: { scheduleId: id } }, 'Delete schedule');

  try {
    await prisma.schedule.delete({ where: { id } });
    log.info({ result: { scheduleId: id } }, 'Schedule deleted');
    return StatusAction.success("Запис видалено");
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message;
    log.error({ error: message, params: { scheduleId: id } }, 'Delete schedule failed');
    return StatusAction.error(message);
  }
}
