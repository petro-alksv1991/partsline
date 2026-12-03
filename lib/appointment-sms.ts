import { BUSINESS_TIME_ZONE, fromBusinessTime, toBusinessTime } from '../utils/common/business-time.utils';

/** SMSFactor single-message API: https://dev.smsfactor.com/en/api/sms/send/send-single */
export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Visits whose start falls on the next calendar day in Europe/Paris.
 * The reminder cron runs once a day at 12:00 there, and the SMS says "demain".
 */
export function tomorrowBusinessWindow(now: Date): { start: Date; end: Date } {
  const wall = toBusinessTime(now);
  const startWall = new Date(wall.getFullYear(), wall.getMonth(), wall.getDate() + 1, 0, 0, 0, 0);
  const endWall = new Date(wall.getFullYear(), wall.getMonth(), wall.getDate() + 2, 0, 0, 0, 0);

  return {
    start: fromBusinessTime(startWall),
    end: fromBusinessTime(endWall),
  };
}

const WORKSHOP_LINES = [
  'Adresse : 17 bis Rue Gay Lussac, 95500 Gonesse.',
  'Merci de votre confiance.',
];

const whenFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: BUSINESS_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export type SmsDelivery =
  | { ok: true; ticket?: string }
  | { ok: false; reason: string };

export function formatAppointmentSmsWhen(start: Date): { date: string; time: string } {
  const parts = whenFormatter.formatToParts(start);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  const hour = value('hour') === '24' ? '00' : value('hour');

  return {
    date: `${value('day')}/${value('month')}/${value('year')}`,
    time: `${hour}:${value('minute')}`,
  };
}

export function confirmationSmsText(date: string, time: string): string {
  return [
    `Bonjour, votre RDV chez AUTO CLUB FR est confirmé le ${date} à ${time}.`,
    ...WORKSHOP_LINES,
  ].join('\n');
}

export function rejectionSmsText(): string {
  return [
    'Bonjour, votre RDV est refusé. Merci de choisir un autre créneau sur notre site.',
    ...WORKSHOP_LINES,
  ].join('\n');
}

export function reminderSmsText(time: string): string {
  return [
    `Bonjour, AUTO CLUB FR vous rappelle votre RDV demain à ${time}.`,
    ...WORKSHOP_LINES,
  ].join('\n');
}

/**
 * SMSFactor expects the destination as digits without "+".
 * A French national number (0XXXXXXXXX) is rewritten to 33XXXXXXXXX.
 */
export function toSmsDestination(phone: string): string | null {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);

  if (digits.length === 10 && digits.startsWith('0')) {
    digits = `33${digits.slice(1)}`;
  }

  if (digits.length === 12 && digits.startsWith('330')) {
    digits = `33${digits.slice(3)}`;
  }

  if (!/^\d{8,15}$/.test(digits)) return null;
  return digits;
}

export function shouldSendAppointmentReminder(input: {
  status: 'ACCEPTED' | 'REJECTED' | null;
  startDate: Date;
  acceptedAt: Date | null;
  reminderSmsSentAt: Date | null;
  smsEnabled: boolean;
  now: Date;
}): boolean {
  if (!input.smsEnabled || input.status !== 'ACCEPTED' || input.reminderSmsSentAt || !input.acceptedAt) {
    return false;
  }

  const visit = input.startDate.getTime();
  const tomorrow = tomorrowBusinessWindow(input.now);
  if (visit < tomorrow.start.getTime() || visit >= tomorrow.end.getTime()) return false;

  // Confirmed less than 24h before the visit: confirmation SMS is enough.
  if (input.acceptedAt.getTime() > visit - DAY_MS) return false;

  return true;
}
