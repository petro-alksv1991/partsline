import { notifyClient } from '@/lib/client-messages';

/**
 * Рішення щодо запису → повідомлення в розділі «Messages» додатку (текст як у SMS) і пуш.
 * Ніколи не кидає помилку.
 */
export async function pushAppointmentDecision(schedule: {
  id: number;
  phone: string;
  startDate: Date;
  status: 'ACCEPTED' | 'REJECTED';
}): Promise<void> {
  await notifyClient({
    scheduleId: schedule.id,
    phone: schedule.phone,
    startDate: schedule.startDate,
    kind: schedule.status === 'ACCEPTED' ? 'confirmation' : 'rejection',
    status: schedule.status,
  });
}
