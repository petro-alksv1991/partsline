import { BUSINESS_TIME_ZONE } from '../utils/common/business-time.utils';

/** SMSFactor single-message API: https://dev.smsfactor.com/en/api/sms/send/send-single */
export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The reminder text says "demain", so it is sent in the last 90 minutes
 * before the 24h mark. That window absorbs a late cron run without firing
 * a day early.
 */
export const REMINDER_GRACE_MS = 90 * 60 * 1000;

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

  const start = input.startDate.getTime();
  const lead = start - input.now.getTime();
  if (lead <= DAY_MS - REMINDER_GRACE_MS || lead > DAY_MS) return false;

  // Confirmed less than 24h before the visit: confirmation SMS is enough.
  if (input.acceptedAt.getTime() > start - DAY_MS) return false;

  return true;
}
