"use server";
import { prisma } from "@/lib/prisma";
import { Schedule, ScheduleSource, ScheduleStatus } from "@prisma/client";
import { StatusAction } from "@/utils/common/status-action.utils";
import { z } from 'zod'
import { HandleError } from "@/utils/common/handle-error.utils";
import logger from "@/lib/logger";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";
import { joinServiceTypeNames } from "@/utils/common/service-type.utils";
import type { SmsDelivery } from "@/lib/appointment-sms";
import {
  sendAppointmentConfirmation,
  sendAppointmentRejection,
} from "@/lib/appointment-sms-delivery";
import { pushAppointmentDecision } from "@/lib/appointment-push";

type ScheduleWriteInput = Omit<
  Schedule,
  "id" | "status" | "source" | "seenByClient" | "acceptedAt" | "reminderSmsSentAt" | "smsEnabled"
>;

function withSmsNote(message: string, sms: SmsDelivery): string {
  return sms.ok ? message : `${message}. SMS не надіслано`;
}

export type ScheduleListItem = {
  id: number;
  carNumber: string;
  name: string;
  phone: string;
  description: string;
  status: ScheduleStatus | null;
  startDate: Date;
  endDate: Date;
  source: ScheduleSource;
  serviceTypeIds: number[];
  serviceTypeName: string | null;
  serviceTypeNames: string[];
};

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

export async function getSchedules(): Promise<ScheduleListItem[]> {
  const log = logger.child({ action: 'getSchedules' });
  log.info('Fetching all schedules');

  const schedules = await prisma.schedule.findMany({
    include: {
      serviceTypes: {
        select: { id: true, name: true },
        orderBy: [{ sort: 'asc' }, { name: 'asc' }],
      },
    },
    orderBy: { startDate: 'asc' },
  });

  return schedules.map((schedule) => ({
    id: schedule.id,
    carNumber: schedule.carNumber,
    name: schedule.name,
    phone: schedule.phone,
    description: schedule.description,
    status: schedule.status,
    startDate: schedule.startDate,
    endDate: schedule.endDate,
    source: schedule.source,
    serviceTypeIds: schedule.serviceTypes.map((item) => item.id),
    serviceTypeName: joinServiceTypeNames(schedule.serviceTypes),
    serviceTypeNames: schedule.serviceTypes.map((item) => item.name),
  }));
}

export async function updateScheduleStatus(id: number, status: ScheduleStatus) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'updateScheduleStatus' });
  log.info({ params: { scheduleId: id, status } }, 'Update schedule status');

  try {
    const current = await prisma.schedule.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!current) return StatusAction.error('Запис не знайдено');

    const becomingAccepted = status === 'ACCEPTED' && current.status !== 'ACCEPTED';
    const becomingRejected = status === 'REJECTED' && current.status !== 'REJECTED';

    const schedule = await prisma.schedule.update({
      where: { id },
      data: {
        status,
        seenByClient: false,
        ...(becomingAccepted ? { acceptedAt: new Date(), reminderSmsSentAt: null } : {}),
      },
    });
    log.info({ result: { scheduleId: schedule.id, status: schedule.status } }, 'Schedule status updated');

    let message = status === 'ACCEPTED' ? 'Запис підтверджено' : 'Запис відхилено';
    if (schedule.smsEnabled && becomingAccepted) {
      message = withSmsNote(message, await sendAppointmentConfirmation(schedule));
    } else if (schedule.smsEnabled && becomingRejected) {
      message = withSmsNote(message, await sendAppointmentRejection(schedule));
    }
    if (becomingAccepted || becomingRejected) {
      await pushAppointmentDecision({ ...schedule, status });
    }

    return StatusAction.success(message, schedule);
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message;
    log.error({ error: message, params: { scheduleId: id } }, 'Update schedule status failed');
    return StatusAction.error(message);
  }
}

export async function createSchedule(data: ScheduleWriteInput) {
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
        source: 'ADMIN',
        // Booked by the staff itself, so it needs no confirmation step.
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      },
    });
    log.info({ result: { scheduleId: schedule.id } }, 'Schedule created');
    const message = withSmsNote('Запис створено', await sendAppointmentConfirmation(schedule));
    await pushAppointmentDecision({ ...schedule, status: 'ACCEPTED' });
    return StatusAction.success(message, schedule);
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message;
    log.error({ error: message }, 'Create schedule failed');
    return StatusAction.error(message);
  }
}

export async function updateSchedule(id: number, data: ScheduleWriteInput) {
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
    const current = await prisma.schedule.findUnique({
      where: { id },
      select: { startDate: true },
    });
    if (!current) return StatusAction.error('Запис не знайдено');

    const startChanged = current.startDate.getTime() !== new Date(data.startDate).getTime();
    const schedule = await prisma.schedule.update({
      where: { id },
      data: {
        carNumber: data.carNumber,
        name: data.name,
        phone: data.phone,
        description: data.description,
        startDate: data.startDate,
        endDate: data.endDate,
        seenByClient: false,
        ...(startChanged ? { reminderSmsSentAt: null } : {}),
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
