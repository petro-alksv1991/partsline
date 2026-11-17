import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { isIntervalAtCapacity } from '@/utils/common/schedule-capacity';

/** Confirmed visits and ones still waiting occupy a bay. Rejected ones do not. */
export const BLOCKING_SCHEDULE_STATUS = {
  OR: [{ status: 'ACCEPTED' as const }, { status: null }],
} satisfies Prisma.ScheduleWhereInput;

export async function isScheduleSlotFull(
  startDate: Date,
  endDate: Date,
  excludeId?: number,
): Promise<boolean> {
  const overlapping = await prisma.schedule.findMany({
    where: {
      ...BLOCKING_SCHEDULE_STATUS,
      ...(excludeId !== undefined ? { id: { not: excludeId } } : {}),
      startDate: { lt: endDate },
      endDate: { gt: startDate },
    },
    select: { startDate: true, endDate: true },
  });

  return isIntervalAtCapacity(
    overlapping.map((item) => ({
      start: item.startDate.getTime(),
      end: item.endDate.getTime(),
    })),
    startDate.getTime(),
    endDate.getTime(),
  );
}
