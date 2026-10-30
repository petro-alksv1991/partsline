'use server';

import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { redirect } from 'next/navigation';
import type { Prisma, ScheduleSource, ScheduleStatus } from '@prisma/client';
import { createAppointmentSchema, type CreateAppointmentInput } from '@/validators/appointment.schema';
import { DEFAULT_EVENT_DURATION } from '@/validators/schedule.schema';
import { HandleError } from '@/utils/common/handle-error.utils';
import { StatusAction } from '@/utils/common/status-action.utils';
import { joinServiceTypeNames } from '@/utils/common/service-type.utils';

export type ServiceTypeItem = {
  id: number;
  name: string;
  duration: number;
  fileUrl: string | null;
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
  source: ScheduleSource;
  startDate: string;
  endDate: string;
  carNumber: string;
  name: string;
  phone: string;
  description: string;
  serviceTypeIds: number[];
  serviceTypeName: string | null;
};

/** Confirmés (ACCEPTED) et en attente / créés par l'admin (null) occupent le créneau. */
const BLOCKING_SCHEDULE_STATUS = {
  OR: [{ status: 'ACCEPTED' as const }, { status: null }],
};

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

const SERVICE_TYPE_SELECT = {
  id: true,
  name: true,
  duration: true,
} as const;

function mapScheduleToPendingAppointment(schedule: {
  id: number;
  status: ScheduleStatus | null;
  source: ScheduleSource;
  startDate: Date;
  endDate: Date;
  carNumber: string;
  name: string;
  phone: string;
  description: string;
  serviceTypes: { id: number; name: string }[];
}): PendingAppointmentItem {
  return {
    id: schedule.id,
    status: schedule.status,
    source: schedule.source,
    startDate: schedule.startDate.toISOString(),
    endDate: schedule.endDate.toISOString(),
    carNumber: schedule.carNumber,
    name: schedule.name,
    phone: schedule.phone,
    description: schedule.description,
    serviceTypeIds: schedule.serviceTypes.map((item) => item.id),
    serviceTypeName: joinServiceTypeNames(schedule.serviceTypes),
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
      fileUrl: true,
    },
    orderBy: [{ sort: 'asc' }, { name: 'asc' }],
  });
}

export async function getBookedSchedules(): Promise<BookedScheduleItem[]> {
  const log = logger.child({ action: 'getBookedSchedules' });
  log.info('Fetching booked schedules for appointment');

  const schedules = await prisma.schedule.findMany({
    where: {
      ...BLOCKING_SCHEDULE_STATUS,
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

/** Le téléphone n'est pas normalisé en base, la correspondance se fait donc en mémoire. */
async function findSchedulesForUser(
  where: Prisma.ScheduleWhereInput,
  orderBy: Prisma.ScheduleOrderByWithRelationInput,
): Promise<PendingAppointmentItem[]> {
  const userPhone = await getAuthenticatedUserPhone();

  if (!userPhone) {
    return [];
  }

  const normalizedUserPhone = normalizePhone(userPhone);

  const schedules = await prisma.schedule.findMany({
    where,
    include: {
      serviceTypes: {
        select: { id: true, name: true },
        orderBy: [{ sort: 'asc' }, { name: 'asc' }],
      },
    },
    orderBy,
  });

  return schedules
    .filter((item) => normalizePhone(item.phone) === normalizedUserPhone)
    .map(mapScheduleToPendingAppointment);
}

/**
 * Seules les demandes prises en ligne (`source === 'CLIENT'`) attendent une
 * décision de l'équipe. Les créneaux saisis par l'admin sont fermes et ne
 * doivent jamais bloquer le client sur l'étape 4.
 */
export async function getPendingAppointment(): Promise<PendingAppointmentItem | null> {
  const log = logger.child({ action: 'getPendingAppointment' });

  const [appointment] = await findSchedulesForUser(
    {
      status: null,
      source: 'CLIENT',
      endDate: { gte: new Date() },
    },
    { startDate: 'desc' },
  );

  if (!appointment) {
    log.info('No pending appointment found for user');
    return null;
  }

  log.info({ scheduleId: appointment.id }, 'Pending appointment found for user');
  return appointment;
}

/** Tous les rendez-vous non encore passés (en attente ou confirmés) de l'utilisateur. */
export async function getUpcomingAppointments(): Promise<PendingAppointmentItem[]> {
  const log = logger.child({ action: 'getUpcomingAppointments' });

  const appointments = await findSchedulesForUser(
    {
      ...BLOCKING_SCHEDULE_STATUS,
      endDate: { gte: new Date() },
    },
    { startDate: 'asc' },
  );

  log.info({ count: appointments.length }, 'Upcoming appointments fetched for user');
  return appointments;
}

/** Historique complet : RDV pris en ligne et créneaux ajoutés par le garage. */
export async function getAppointmentHistory(): Promise<PendingAppointmentItem[]> {
  const log = logger.child({ action: 'getAppointmentHistory' });

  const appointments = await findSchedulesForUser({}, { startDate: 'desc' });

  log.info({ count: appointments.length }, 'Appointment history fetched for user');
  return appointments;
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
      serviceTypes: {
        select: { id: true, name: true },
        orderBy: [{ sort: 'asc' }, { name: 'asc' }],
      },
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

async function isSlotBooked(startDate: Date, endDate: Date): Promise<boolean> {
  const conflict = await prisma.schedule.findFirst({
    where: {
      ...BLOCKING_SCHEDULE_STATUS,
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

  const {
    serviceTypeIds,
    startDate: startDateInput,
    appointmentName,
    phone,
    carNumber,
    description,
  } = parsed.data;

  const uniqueServiceTypeIds = [...new Set(serviceTypeIds)];
  const serviceTypes = await prisma.serviceType.findMany({
    where: { id: { in: uniqueServiceTypeIds } },
    select: SERVICE_TYPE_SELECT,
  });

  if (serviceTypes.length !== uniqueServiceTypeIds.length) {
    log.error({ serviceTypeIds: uniqueServiceTypeIds }, 'Service type not found');
    return StatusAction.error('Service introuvable');
  }

  const startDate = new Date(startDateInput);
  const durationHours = serviceTypes.reduce((sum, item) => sum + item.duration, 0);
  const durationMinutes = durationHours > 0 ? durationHours * 60 : DEFAULT_EVENT_DURATION;
  const endDate = new Date(startDate.getTime() + durationMinutes * 60_000);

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
        description: description.trim(),
        startDate,
        endDate,
        source: 'CLIENT',
        serviceTypes: {
          connect: serviceTypes.map((item) => ({ id: item.id })),
        },
      },
      include: {
        serviceTypes: {
          select: { id: true, name: true },
          orderBy: [{ sort: 'asc' }, { name: 'asc' }],
        },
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
