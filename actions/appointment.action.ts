'use server';

import moment from 'moment';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { redirect } from 'next/navigation';
import type { ScheduleStatus } from '@prisma/client';
import { createAppointmentSchema, type CreateAppointmentInput } from '@/validators/appointment.schema';
import { DEFAULT_EVENT_DURATION } from '@/validators/schedule.schema';
import { HandleError } from '@/utils/common/handle-error.utils';
import { StatusAction } from '@/utils/common/status-action.utils';

export type ServiceTypeItem = {
  id: number;
  name: string;
  duration: number;
};

export type BookedScheduleItem = {
  start: string;
  end: string;
};

export type AppointmentUserInfo = {
  name: string;
  phone: string;
};

export type PendingAppointmentItem = {
  id: number;
  status: ScheduleStatus | null;
  startDate: string;
  endDate: string;
  carNumber: string;
  name: string;
  phone: string;
  serviceTypeId: number | null;
  serviceTypeName: string | null;
};

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

function mapScheduleToPendingAppointment(schedule: {
  id: number;
  status: ScheduleStatus | null;
  startDate: Date;
  endDate: Date;
  carNumber: string;
  name: string;
  phone: string;
  serviceTypeId: number | null;
  serviceType: { name: string } | null;
}): PendingAppointmentItem {
  return {
    id: schedule.id,
    status: schedule.status,
    startDate: schedule.startDate.toISOString(),
    endDate: schedule.endDate.toISOString(),
    carNumber: schedule.carNumber,
    name: schedule.name,
    phone: schedule.phone,
    serviceTypeId: schedule.serviceTypeId,
    serviceTypeName: schedule.serviceType?.name ?? null,
  };
}

async function getAuthenticatedUserPhone(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string })?.id;

  if (!userId) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { phone: true },
  });

  return user?.phone?.trim() ?? null;
}

function isScheduleOwnedByUser(schedulePhone: string, userPhone: string | null): boolean {
  if (!userPhone) {
    return false;
  }

  return normalizePhone(schedulePhone) === normalizePhone(userPhone);
}

export async function getServiceTypes(): Promise<ServiceTypeItem[]> {
  const log = logger.child({ action: 'getServiceTypes' });
  log.info('Fetching service types for appointment');

  return prisma.serviceType.findMany({
    select: {
      id: true,
      name: true,
      duration: true,
    },
    orderBy: { name: 'asc' },
  });
}

export async function getBookedSchedules(): Promise<BookedScheduleItem[]> {
  const log = logger.child({ action: 'getBookedSchedules' });
  log.info('Fetching booked schedules for appointment');

  const schedules = await prisma.schedule.findMany({
    where: {
      status: 'ACCEPTED',
      endDate: { gte: new Date() },
    },
    select: {
      startDate: true,
      endDate: true,
    },
  });

  return schedules.map((schedule) => ({
    start: schedule.startDate.toISOString(),
    end: schedule.endDate.toISOString(),
  }));
}

export async function getPendingAppointment(): Promise<PendingAppointmentItem | null> {
  const log = logger.child({ action: 'getPendingAppointment' });
  const userPhone = await getAuthenticatedUserPhone();

  if (!userPhone) {
    return null;
  }

  const normalizedUserPhone = normalizePhone(userPhone);

  const schedules = await prisma.schedule.findMany({
    where: {
      status: null,
      endDate: { gte: new Date() },
    },
    include: {
      serviceType: { select: { name: true } },
    },
    orderBy: { startDate: 'desc' },
  });

  const schedule = schedules.find(
    (item) => normalizePhone(item.phone) === normalizedUserPhone,
  );

  if (!schedule) {
    log.info('No pending appointment found for user');
    return null;
  }

  log.info({ scheduleId: schedule.id }, 'Pending appointment found for user');
  return mapScheduleToPendingAppointment(schedule);
}

export async function getAppointmentById(id: number): Promise<PendingAppointmentItem | null> {
  const log = logger.child({ action: 'getAppointmentById' });
  const userPhone = await getAuthenticatedUserPhone();

  if (!userPhone) {
    return null;
  }

  const schedule = await prisma.schedule.findUnique({
    where: { id },
    include: {
      serviceType: { select: { name: true } },
    },
  });

  if (!schedule || !isScheduleOwnedByUser(schedule.phone, userPhone)) {
    log.warn({ scheduleId: id }, 'Appointment not found or not owned by user');
    return null;
  }

  return mapScheduleToPendingAppointment(schedule);
}

export async function getAppointmentUserInfo(): Promise<AppointmentUserInfo> {
  const log = logger.child({ action: 'getAppointmentUserInfo' });
  const session = await getServerSession(authOptions);

  if (!(session?.user as { id?: string })?.id) {
    redirect('/login?returnTo=/account/make-appointment');
  }

  const userId = session!.user!.id as string;
  log.info({ userId }, 'Fetching appointment user info');

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      firstName: true,
      phone: true,
    },
  });

  return {
    name: user?.firstName?.trim() ?? '',
    phone: user?.phone?.trim() ?? '',
  };
}

function buildScheduleDates(date: Date, time: string, durationMinutes: number) {
  const [hours, minutes] = time.split(':').map(Number);
  const start = moment(date)
    .hour(hours)
    .minute(minutes)
    .second(0)
    .millisecond(0)
    .toDate();
  const end = moment(start).add(durationMinutes, 'minutes').toDate();
  return { start, end };
}

async function isSlotBooked(startDate: Date, endDate: Date): Promise<boolean> {
  const conflict = await prisma.schedule.findFirst({
    where: {
      status: 'ACCEPTED',
      startDate: { lt: endDate },
      endDate: { gt: startDate },
    },
    select: { id: true },
  });

  return conflict !== null;
}

async function createScheduleFromInput(input: CreateAppointmentInput, action: string) {
  const log = logger.child({ action });

  const parsed = createAppointmentSchema.safeParse(input);

  if (!parsed.success) {
    const message = parsed.error.issues.map((issue) => issue.message).join(', ');
    log.error({ error: message }, 'Appointment validation failed');
    return StatusAction.error(message);
  }

  const { serviceTypeId, date, time, appointmentName, phone, carNumber } = parsed.data;

  const serviceType = await prisma.serviceType.findUnique({
    where: { id: serviceTypeId },
    select: { id: true, name: true, duration: true },
  });

  if (!serviceType) {
    log.error({ serviceTypeId }, 'Service type not found');
    return StatusAction.error('Service introuvable');
  }

  const selectedDate = new Date(date);
  if (Number.isNaN(selectedDate.getTime())) {
    return StatusAction.error('Date invalide');
  }

  const durationMinutes = serviceType.duration > 0 ? serviceType.duration * 60 : DEFAULT_EVENT_DURATION;
  const { start: startDate, end: endDate } = buildScheduleDates(selectedDate, time, durationMinutes);

  if (await isSlotBooked(startDate, endDate)) {
    log.warn({ startDate, endDate }, 'Appointment slot already booked');
    return StatusAction.error("Ce créneau n'est plus disponible");
  }

  try {
    const schedule = await prisma.schedule.create({
      data: {
        carNumber,
        name: appointmentName,
        phone,
        description: '',
        startDate,
        endDate,
        serviceTypeId: serviceType.id,
      },
    });

    log.info({ scheduleId: schedule.id }, 'Appointment created');
    return StatusAction.success('Rendez-vous enregistré', schedule);
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message;
    log.error({ error: message }, 'Create appointment failed');
    return StatusAction.error(message);
  }
}

export async function createAppointment(input: CreateAppointmentInput) {
  const session = await getServerSession(authOptions);

  if (!(session?.user as { id?: string })?.id) {
    logger.child({ action: 'createAppointment' }).warn('Unauthorized appointment creation attempt');
    return StatusAction.unauthorized();
  }

  return createScheduleFromInput(input, 'createAppointment');
}

export async function createGuestAppointment(input: CreateAppointmentInput) {
  return createScheduleFromInput(input, 'createGuestAppointment');
}
