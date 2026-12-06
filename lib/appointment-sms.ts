import { BUSINESS_TIME_ZONE, toBusinessTime } from '../utils/common/business-time.utils';

/** SMSFactor single-message API: https://dev.smsfactor.com/en/api/sms/send/send-single */
export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/** A reminder that would come later is sent this long before the visit instead. */
export const REMINDER_MIN_LEAD_MS = HOUR_MS;

/** Europe/Paris hours when no reminder is sent; a due reminder waits for the morning. */
const QUIET_FROM_HOUR = 21;
const QUIET_UNTIL_HOUR = 8;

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

export type ReminderDay = 'today' | 'tomorrow';

export function reminderSmsText(time: string, day: ReminderDay): string {
  const when = day === 'today' ? "aujourd'hui" : 'demain';
  return [
    `Bonjour, AUTO CLUB FR vous rappelle votre RDV ${when} à ${time}.`,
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

/**
 * 24h before the visit, or 24h after the confirmation when it came later than that,
 * but no later than REMINDER_MIN_LEAD_MS before the visit.
 * Null for a visit confirmed less than 24h ahead: the confirmation SMS is enough then.
 */
export function reminderDueAt(startDate: Date, acceptedAt: Date): Date | null {
  const visit = startDate.getTime();
  const accepted = acceptedAt.getTime();
  if (accepted > visit - DAY_MS) return null;

  const afterConfirmation = Math.min(accepted + DAY_MS, visit - REMINDER_MIN_LEAD_MS);
  return new Date(Math.max(visit - DAY_MS, afterConfirmation));
}

export function reminderDay(startDate: Date, now: Date): ReminderDay {
  const visit = toBusinessTime(startDate);
  const today = toBusinessTime(now);
  const sameDay =
    visit.getFullYear() === today.getFullYear() &&
    visit.getMonth() === today.getMonth() &&
    visit.getDate() === today.getDate();
  return sameDay ? 'today' : 'tomorrow';
}

function isQuietHour(now: Date): boolean {
  const hour = toBusinessTime(now).getHours();
  return hour >= QUIET_FROM_HOUR || hour < QUIET_UNTIL_HOUR;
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

  const due = reminderDueAt(input.startDate, input.acceptedAt);
  if (!due) return false;

  const now = input.now.getTime();
  if (now < due.getTime() || now >= input.startDate.getTime()) return false;

  return !isQuietHour(input.now);
}
