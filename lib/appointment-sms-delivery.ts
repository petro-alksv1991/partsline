import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import {
  confirmationSmsText,
  formatAppointmentSmsWhen,
  DAY_MS,
  rejectionSmsText,
  reminderDay,
  reminderSmsText,
  shouldSendAppointmentReminder,
  type SmsDelivery,
} from '@/lib/appointment-sms';
import { sendSms } from '@/lib/sms-factor';
import { notifyClient } from '@/lib/client-messages';

const log = logger.child({ module: 'appointment-sms' });

async function deliver(
  scheduleId: number,
  kind: 'confirmation' | 'rejection' | 'reminder',
  phone: string,
  text: string,
): Promise<SmsDelivery> {
  const result = await sendSms(phone, text);
  if (result.ok === false) {
    log.error({ scheduleId, kind, reason: result.reason }, 'Appointment SMS was not sent');
  } else {
    log.info({ scheduleId, kind, ticket: result.ticket }, 'Appointment SMS sent');
  }
  return result;
}

export async function sendAppointmentConfirmation(schedule: {
  id: number;
  phone: string;
  startDate: Date;
}): Promise<SmsDelivery> {
  const when = formatAppointmentSmsWhen(schedule.startDate);
  return deliver(
    schedule.id,
    'confirmation',
    schedule.phone,
    confirmationSmsText(when.date, when.time),
  );
}

export async function sendAppointmentRejection(schedule: {
  id: number;
  phone: string;
}): Promise<SmsDelivery> {
  return deliver(schedule.id, 'rejection', schedule.phone, rejectionSmsText());
}

export async function sendDueAppointmentReminders(now = new Date()): Promise<{
  checked: number;
  sent: number;
  failed: number;
}> {
  const candidates = await prisma.schedule.findMany({
    where: {
      status: 'ACCEPTED',
      smsEnabled: true,
      reminderSmsSentAt: null,
      acceptedAt: { not: null },
      startDate: {
        gt: now,
        lte: new Date(now.getTime() + DAY_MS),
      },
    },
    select: {
      id: true,
      phone: true,
      startDate: true,
      acceptedAt: true,
      status: true,
      reminderSmsSentAt: true,
      smsEnabled: true,
    },
  });

  let sent = 0;
  let failed = 0;

  for (const schedule of candidates) {
    if (!shouldSendAppointmentReminder({ ...schedule, status: schedule.status, now })) continue;

    const claimed = await prisma.schedule.updateMany({
      where: { id: schedule.id, status: 'ACCEPTED', reminderSmsSentAt: null },
      data: { reminderSmsSentAt: now },
    });
    if (claimed.count !== 1) continue;

    const when = formatAppointmentSmsWhen(schedule.startDate);
    const day = reminderDay(schedule.startDate, now);
    // Те саме нагадування — у розділ «Messages» додатку (повтор після збою SMS не дублюється).
    await notifyClient({
      scheduleId: schedule.id,
      phone: schedule.phone,
      startDate: schedule.startDate,
      kind: 'reminder',
      day,
    });
    const result = await deliver(schedule.id, 'reminder', schedule.phone, reminderSmsText(when.time, day));

    if (result.ok) {
      sent += 1;
      continue;
    }

    failed += 1;
    await prisma.schedule.updateMany({
      where: { id: schedule.id, reminderSmsSentAt: now },
      data: { reminderSmsSentAt: null },
    });
  }

  log.info({ checked: candidates.length, sent, failed }, 'Appointment reminder run');
  return { checked: candidates.length, sent, failed };
}
