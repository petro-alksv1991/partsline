import type { Locale, ScheduleSource, ScheduleStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { joinServiceTypeNames } from '@/utils/common/service-type.utils';
import { translationWhere, trName } from '@/lib/mobile/i18n';

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

type ScheduleRow = {
  id: number;
  status: ScheduleStatus | null;
  source: ScheduleSource;
  startDate: Date;
  endDate: Date;
  carNumber: string;
  name: string;
  phone: string;
  description: string;
  serviceTypes: { id: number; name: string; translations?: { name: string }[] }[];
};

/** Та сама форма, що PendingAppointmentItem у actions/appointment.action.ts. */
export function appointmentDTO(s: ScheduleRow) {
  return {
    id: s.id,
    status: s.status,
    source: s.source,
    startDate: s.startDate.toISOString(),
    endDate: s.endDate.toISOString(),
    carNumber: s.carNumber,
    name: s.name,
    phone: s.phone,
    description: s.description,
    serviceTypeIds: s.serviceTypes.map((i) => i.id),
    serviceTypeName: joinServiceTypeNames(s.serviceTypes.map((i) => ({ name: trName(i) }))),
  };
}

/**
 * Записи користувача: на сайті власність визначається телефоном (у Schedule немає userId).
 * Назви послуг — мовою додатку (locale), без перекладу — французькі.
 */
export async function schedulesForPhone(
  userPhone: string | null | undefined,
  where: Record<string, unknown>,
  orderBy: Record<string, 'asc' | 'desc'>,
  locale: Locale | null = null,
) {
  const phone = normalizePhone(userPhone ?? '');
  if (!phone) return [];
  const rows = await prisma.schedule.findMany({
    where,
    include: {
      serviceTypes: {
        select: { id: true, name: true, translations: { ...translationWhere(locale), select: { name: true } } },
        orderBy: [{ sort: 'asc' }, { name: 'asc' }],
      },
    },
    orderBy,
  });
  return rows.filter((r) => normalizePhone(r.phone) === phone).map(appointmentDTO);
}
