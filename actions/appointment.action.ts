'use server';

import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';

export type ServiceTypeItem = {
  id: number;
  name: string;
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
