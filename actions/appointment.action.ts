'use server';

import moment from 'moment';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { redirect } from 'next/navigation';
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
      endDate: { gte: new Date() },
      OR: [{ status: null }, { status: { not: 'REJECTED' } }],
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
      startDate: { lt: endDate },
      endDate: { gt: startDate },
      OR: [{ status: null }, { status: { not: 'REJECTED' } }],
    },
    select: { id: true },
  });

  return conflict !== null;
}

export async function createAppointment(input: CreateAppointmentInput) {
  const log = logger.child({ action: 'createAppointment' });
  const session = await getServerSession(authOptions);

  if (!(session?.user as { id?: string })?.id) {
    log.warn('Unauthorized appointment creation attempt');
    return StatusAction.unauthorized();
  }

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

    log.info({ scheduleId: schedule.id, userId: session.user!.id }, 'Appointment created');
    return StatusAction.success('Rendez-vous enregistré', schedule);
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message;
    log.error({ error: message }, 'Create appointment failed');
    return StatusAction.error(message);
  }
}
