'use server';

import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';

export type ServiceTypeItem = {
  id: number;
  name: string;
};

export type BookedScheduleItem = {
  start: string;
  end: string;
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
