import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

/** Décisions du garage (confirmé / refusé) ou créneaux saisis par l'admin, pas encore vus par le client. */
const UNSEEN_NOTIFICATION_WHERE: Prisma.ScheduleWhereInput = {
  seenByClient: false,
  OR: [{ status: { not: null } }, { source: 'ADMIN' }],
};

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

/** Le téléphone n'est pas normalisé en base, la correspondance se fait donc en mémoire. */
export async function findUnseenAppointmentNotificationIds(userId: string): Promise<number[]> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { phone: true },
  });
  const userPhone = user?.phone?.trim();

  if (!userPhone) {
    return [];
  }

  const normalizedUserPhone = normalizePhone(userPhone);
  const schedules = await prisma.schedule.findMany({
    where: UNSEEN_NOTIFICATION_WHERE,
    select: { id: true, phone: true },
  });

  return schedules
    .filter((item) => normalizePhone(item.phone) === normalizedUserPhone)
    .map((item) => item.id);
}

export async function markAppointmentNotificationsSeen(ids: number[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }

  await prisma.schedule.updateMany({
    where: { id: { in: ids }, seenByClient: false },
    data: { seenByClient: true },
  });
}
