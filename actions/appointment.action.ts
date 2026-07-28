'use server';

import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { redirect } from 'next/navigation';

export type ServiceTypeItem = {
  id: number;
  name: string;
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
