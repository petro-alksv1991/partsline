import { describe, expect, it } from 'vitest';
import {
  confirmationSmsText,
  DAY_MS,
  formatAppointmentSmsWhen,
  rejectionSmsText,
  reminderSmsText,
  REMINDER_GRACE_MS,
  shouldSendAppointmentReminder,
  toSmsDestination,
} from '../lib/appointment-sms';
import { buildSmsFactorRequest, interpretSmsFactorResponse } from '../lib/sms-factor';

const ADDRESS = 'Adresse : 17 bis Rue Gay Lussac, 95500 Gonesse.\nMerci de votre confiance.';

describe('appointment SMS text', () => {
  it('formats the workshop date and time in Europe/Paris', () => {
    expect(formatAppointmentSmsWhen(new Date('2026-12-04T13:30:00.000Z'))).toEqual({
      date: '04/12/2026',
      time: '14:30',
    });
  });

  it('builds the confirmation, refusal and reminder texts', () => {
    expect(confirmationSmsText('04/12/2026', '14:30')).toBe(
      `Bonjour, votre RDV chez AUTO CLUB FR est confirmé le 04/12/2026 à 14:30.\n${ADDRESS}`,
    );
    expect(rejectionSmsText()).toBe(
      `Bonjour, votre RDV est refusé. Merci de choisir un autre créneau sur notre site.\n${ADDRESS}`,
    );
    expect(reminderSmsText('14:30')).toBe(
      `Bonjour, AUTO CLUB FR vous rappelle votre RDV demain à 14:30.\n${ADDRESS}`,
    );
  });
});

describe('toSmsDestination', () => {
  it('normalizes French numbers to SMSFactor digits', () => {
    expect(toSmsDestination('+33612345678')).toBe('33612345678');
    expect(toSmsDestination('06 12 34 56 78')).toBe('33612345678');
    expect(toSmsDestination('0033612345678')).toBe('33612345678');
    expect(toSmsDestination('+33 06 12 34 56 78')).toBe('33612345678');
  });

  it('keeps an international number that is not French', () => {
    expect(toSmsDestination('+380501234567')).toBe('380501234567');
  });

  it('rejects a number that is too short', () => {
    expect(toSmsDestination('12345')).toBeNull();
  });
});

describe('shouldSendAppointmentReminder', () => {
  const start = new Date('2026-12-04T13:30:00.000Z');
  const acceptedEarly = new Date(start.getTime() - 3 * DAY_MS);

  function decide(now: Date, overrides: Partial<Parameters<typeof shouldSendAppointmentReminder>[0]> = {}) {
    return shouldSendAppointmentReminder({
      status: 'ACCEPTED',
      startDate: start,
      acceptedAt: acceptedEarly,
      reminderSmsSentAt: null,
      smsEnabled: true,
      now,
      ...overrides,
    });
  }

  it('sends during the last 90 minutes before the 24h mark', () => {
    expect(decide(new Date(start.getTime() - DAY_MS))).toBe(true);
    expect(decide(new Date(start.getTime() - DAY_MS + REMINDER_GRACE_MS - 1))).toBe(true);
  });

  it('waits while the visit is still more than 24 hours away', () => {
    expect(decide(new Date(start.getTime() - DAY_MS - 1))).toBe(false);
  });

  it('does not send once the reminder window has passed', () => {
    expect(decide(new Date(start.getTime() - DAY_MS + REMINDER_GRACE_MS))).toBe(false);
  });

  it('skips a visit confirmed less than 24 hours before it starts', () => {
    expect(
      decide(new Date(start.getTime() - 23 * 60 * 60 * 1000), {
        acceptedAt: new Date(start.getTime() - 2 * 60 * 60 * 1000),
      }),
    ).toBe(false);
  });

  it('skips rejected, already reminded, and not-yet-accepted visits', () => {
    expect(decide(new Date(start.getTime() - DAY_MS), { status: 'REJECTED' })).toBe(false);
    expect(decide(new Date(start.getTime() - DAY_MS), { reminderSmsSentAt: new Date() })).toBe(false);
    expect(decide(new Date(start.getTime() - DAY_MS), { acceptedAt: null })).toBe(false);
    expect(decide(new Date(start.getTime() - DAY_MS), { smsEnabled: false })).toBe(false);
  });
});

describe('SMSFactor request', () => {
  it('sends a single alert with the token in the Authorization header', () => {
    const built = buildSmsFactorRequest({
      smsUrl: 'https://api.smsfactor.com/send',
      sender: 'AUTOCLUBFR',
      token: 'secret-token',
      to: '33612345678',
      text: 'Bonjour\nà',
    });

    expect(built).not.toHaveProperty('error');
    if ('error' in built) return;

    const url = new URL(built.url);
    expect(url.origin + url.pathname).toBe('https://api.smsfactor.com/send');
    expect(url.searchParams.get('text')).toBe('Bonjour\nà');
    expect(url.searchParams.get('to')).toBe('33612345678');
    expect(url.searchParams.get('sender')).toBe('AUTOCLUBFR');
    expect(url.searchParams.get('pushtype')).toBe('alert');
    expect(url.searchParams.has('token')).toBe(false);
    expect(built.headers).toEqual({
      Accept: 'application/json',
      Authorization: 'Bearer secret-token',
    });
  });

  it('accepts a token already present on SMS_URL', () => {
    const built = buildSmsFactorRequest({
      smsUrl: 'https://api.smsfactor.com/send?token=from-url',
      sender: 'AUTOCLUBFR',
      to: '33612345678',
      text: 'Bonjour',
    });

    expect(built).not.toHaveProperty('error');
    if ('error' in built) return;
    expect(new URL(built.url).searchParams.get('token')).toBe('from-url');
    expect(built.headers.Authorization).toBeUndefined();
  });

  it('reads provider statuses from the documented response', () => {
    expect(interpretSmsFactorResponse(200, { status: 1, message: 'OK', ticket: '14672468', sent: 1 })).toEqual({
      ok: true,
      ticket: '14672468',
    });
    expect(interpretSmsFactorResponse(200, { status: -8, message: 'OK', sent: 0, ticket: 9 })).toEqual({
      ok: true,
      ticket: '9',
    });
    expect(interpretSmsFactorResponse(200, { status: 1, sent: 0 })).toEqual({
      ok: false,
      reason: 'SMS provider accepted the request but sent nothing',
    });
    expect(interpretSmsFactorResponse(200, { status: -1 }).ok).toBe(false);
  });
});
