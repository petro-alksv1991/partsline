import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { formatAppointmentSmsWhen, toSmsDestination } from '@/lib/appointment-sms';
import { sendExpoPush, type PushMessage } from '@/lib/expo-push';

const log = logger.child({ module: 'appointment-push' });

/** Той самий id каналу Android, що створює додаток (src/lib/push.ts). */
const CHANNEL_ID = 'appointments';

/** 06 12…, +33 6 12…, 0033… → один і той самий ключ. */
function phoneKey(phone: string): string {
  return toSmsDestination(phone) ?? phone.replace(/\D/g, '');
}

/**
 * У Schedule немає userId: власника запису визначаємо за телефоном, як і на сайті.
 * Повертає push-токени всіх пристроїв користувачів з цим номером.
 */
async function tokensForPhone(phone: string): Promise<string[]> {
  const key = phoneKey(phone);
  if (!key) return [];
  const users = await prisma.user.findMany({
    where: { phone: { not: null }, pushTokens: { some: {} } },
    select: { phone: true, pushTokens: { select: { token: true } } },
  });
  return users
    .filter((u) => u.phone && phoneKey(u.phone) === key)
    .flatMap((u) => u.pushTokens.map((t) => t.token));
}

export function appointmentPushMessage(
  scheduleId: number,
  decision: 'ACCEPTED' | 'REJECTED',
  startDate: Date,
): PushMessage {
  const data = { type: 'appointment', id: scheduleId, status: decision };
  if (decision === 'ACCEPTED') {
    const when = formatAppointmentSmsWhen(startDate);
    return {
      title: 'Rendez-vous confirmé',
      body: `Votre rendez-vous chez AUTO CLUB FR est confirmé le ${when.date} à ${when.time}.`,
      data,
      channelId: CHANNEL_ID,
    };
  }
  return {
    title: 'Rendez-vous refusé',
    body: "Votre demande de rendez-vous n'a pas pu être acceptée. Merci de choisir un autre créneau ou de nous contacter.",
    data,
    channelId: CHANNEL_ID,
  };
}

/** Пуш у мобільний додаток про рішення щодо запису. Ніколи не кидає помилку. */
export async function pushAppointmentDecision(schedule: {
  id: number;
  phone: string;
  startDate: Date;
  status: 'ACCEPTED' | 'REJECTED';
}): Promise<void> {
  try {
    const tokens = await tokensForPhone(schedule.phone);
    if (!tokens.length) return;
    const result = await sendExpoPush(
      tokens,
      appointmentPushMessage(schedule.id, schedule.status, schedule.startDate),
    );
    log.info({ scheduleId: schedule.id, status: schedule.status, ...result }, 'Appointment push sent');
  } catch (error) {
    log.error(
      { scheduleId: schedule.id, error: error instanceof Error ? error.message : String(error) },
      'Appointment push failed',
    );
  }
}
