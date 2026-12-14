import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import {
  confirmationSmsText,
  formatAppointmentSmsWhen,
  rejectionSmsText,
  reminderSmsText,
  toSmsDestination,
  type ReminderDay,
} from '@/lib/appointment-sms';
import { sendPush } from '@/lib/fcm-push';

const log = logger.child({ module: 'client-messages' });

export type ClientMessageKind = 'confirmation' | 'rejection' | 'reminder';

const TITLES: Record<ClientMessageKind, string> = {
  confirmation: 'Rendez-vous confirmé',
  rejection: 'Rendez-vous refusé',
  reminder: 'Rappel de rendez-vous',
};

/** 06 12…, +33 6 12…, 0033… → один і той самий ключ. */
export function phoneKey(phone: string | null | undefined): string {
  if (!phone) return '';
  return toSmsDestination(phone) ?? phone.replace(/\D/g, '');
}

/** Текст повідомлення — дослівно той, що йде клієнту в SMS. */
export function clientMessageContent(
  kind: ClientMessageKind,
  startDate: Date,
  day: ReminderDay = 'tomorrow',
): { title: string; body: string } {
  const when = formatAppointmentSmsWhen(startDate);
  const body =
    kind === 'confirmation'
      ? confirmationSmsText(when.date, when.time)
      : kind === 'rejection'
        ? rejectionSmsText()
        : reminderSmsText(when.time, day);
  return { title: TITLES[kind], body };
}

/** Push-токени всіх пристроїв користувачів з цим номером. */
async function tokensForPhoneKey(key: string): Promise<string[]> {
  const users = await prisma.user.findMany({
    where: { phone: { not: null }, pushTokens: { some: {} } },
    select: { phone: true, pushTokens: { select: { token: true } } },
  });
  return users
    .filter((u) => phoneKey(u.phone) === key)
    .flatMap((u) => u.pushTokens.map((t) => t.token));
}

/**
 * Зберігає повідомлення в розділі «Messages» додатку і надсилає пуш.
 * Нагадування для одного й того самого візиту записується один раз.
 * Ніколи не кидає помилку: SMS і зміна запису не мають від цього падати.
 */
export async function notifyClient(input: {
  scheduleId: number;
  phone: string;
  startDate: Date;
  kind: ClientMessageKind;
  day?: ReminderDay;
  /** Для пуша: старі версії додатку показують тост за статусом. */
  status?: 'ACCEPTED' | 'REJECTED';
}): Promise<void> {
  const { scheduleId, kind } = input;
  try {
    const key = phoneKey(input.phone);
    if (!key) return;

    const content = clientMessageContent(kind, input.startDate, input.day);
    const dedupeKey = kind === 'reminder' ? `reminder:${scheduleId}:${input.startDate.toISOString()}` : null;

    let message: { id: number };
    try {
      message = await prisma.clientMessage.create({
        data: { phoneKey: key, scheduleId, kind, dedupeKey, ...content },
        select: { id: true },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return;
      throw error;
    }

    const tokens = await tokensForPhoneKey(key);
    if (!tokens.length) return;
    const data: Record<string, string> = {
      type: 'appointment',
      id: String(scheduleId),
      messageId: String(message.id),
      kind,
    };
    if (input.status) data.status = input.status;
    const result = await sendPush(tokens, { ...content, data });
    log.info({ scheduleId, kind, messageId: message.id, ...result }, 'Client message push sent');
  } catch (error) {
    log.error(
      { scheduleId, kind, error: error instanceof Error ? error.message : String(error) },
      'Client message failed',
    );
  }
}

const MESSAGE_LIMIT = 100;

export async function listClientMessages(phone: string | null | undefined) {
  const key = phoneKey(phone);
  if (!key) return { messages: [], unread: 0 };
  const [rows, unread] = await Promise.all([
    prisma.clientMessage.findMany({
      where: { phoneKey: key },
      orderBy: { createdAt: 'desc' },
      take: MESSAGE_LIMIT,
      select: { id: true, scheduleId: true, kind: true, title: true, body: true, readAt: true, createdAt: true },
    }),
    prisma.clientMessage.count({ where: { phoneKey: key, readAt: null } }),
  ]);
  return {
    messages: rows.map((m) => ({
      id: m.id,
      scheduleId: m.scheduleId,
      kind: m.kind,
      title: m.title,
      body: m.body,
      read: m.readAt !== null,
      createdAt: m.createdAt.toISOString(),
    })),
    unread,
  };
}

export async function markClientMessagesRead(phone: string | null | undefined): Promise<void> {
  const key = phoneKey(phone);
  if (!key) return;
  await prisma.clientMessage.updateMany({ where: { phoneKey: key, readAt: null }, data: { readAt: new Date() } });
}
