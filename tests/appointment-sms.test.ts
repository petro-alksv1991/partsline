import { describe, expect, it } from 'vitest';
import {
  confirmationSmsText,
  DAY_MS,
  formatAppointmentSmsWhen,
  HOUR_MS,
  rejectionSmsText,
  reminderDay,
  reminderDueAt,
  reminderSmsText,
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
    expect(reminderSmsText('14:30', 'tomorrow')).toBe(
      `Bonjour, AUTO CLUB FR vous rappelle votre RDV demain à 14:30.\n${ADDRESS}`,
    );
    expect(reminderSmsText('14:30', 'today')).toBe(
      `Bonjour, AUTO CLUB FR vous rappelle votre RDV aujourd'hui à 14:30.\n${ADDRESS}`,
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

describe('reminderDueAt', () => {
  const start = new Date('2026-12-04T15:00:00.000Z');

  it('is 24 hours before a visit confirmed early enough', () => {
    expect(reminderDueAt(start, new Date('2026-12-01T10:00:00.000Z'))).toEqual(
      new Date('2026-12-03T15:00:00.000Z'),
    );
  });

  it('is 24 hours after a confirmation made less than a day before the visit', () => {
    expect(reminderDueAt(start, new Date('2026-12-03T12:00:00.000Z'))).toEqual(
      new Date('2026-12-04T12:00:00.000Z'),
    );
  });

  it('comes 1 hour before the visit when 24 hours after the confirmation would be later', () => {
    expect(reminderDueAt(start, new Date('2026-12-03T14:30:00.000Z'))).toEqual(
      new Date('2026-12-04T14:00:00.000Z'),
    );
    expect(reminderDueAt(start, new Date('2026-12-03T15:00:00.000Z'))).toEqual(
      new Date('2026-12-04T14:00:00.000Z'),
    );
  });

  it('is null for a visit confirmed less than 24 hours ahead', () => {
    for (const hoursAhead of [23, 20, 19, 10, 1]) {
      const acceptedAt = new Date(start.getTime() - hoursAhead * HOUR_MS);
      expect(reminderDueAt(start, acceptedAt)).toBeNull();
    }
  });
});

describe('reminderDay', () => {
  const start = new Date('2026-12-04T13:30:00.000Z');

  it('compares calendar days in Europe/Paris', () => {
    expect(reminderDay(start, new Date('2026-12-03T13:30:00.000Z'))).toBe('tomorrow');
    expect(reminderDay(start, new Date('2026-12-04T09:00:00.000Z'))).toBe('today');
    expect(reminderDay(start, new Date('2026-12-03T23:30:00.000Z'))).toBe('today');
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

  it('sends from 24 hours before the visit until it starts', () => {
    expect(decide(new Date('2026-12-03T13:00:00.000Z'))).toBe(false);
    expect(decide(new Date('2026-12-03T13:30:00.000Z'))).toBe(true);
    expect(decide(new Date('2026-12-04T12:00:00.000Z'))).toBe(true);
    expect(decide(new Date('2026-12-04T13:30:00.000Z'))).toBe(false);
  });

  it('sends a visit confirmed just over 24 hours ahead 1 hour before it', () => {
    const tight = { acceptedAt: new Date('2026-12-03T13:00:00.000Z') };
    expect(decide(new Date('2026-12-04T12:15:00.000Z'), tight)).toBe(false);
    expect(decide(new Date('2026-12-04T12:30:00.000Z'), tight)).toBe(true);
  });

  it('sends a next-day booking about 24 hours after it was confirmed', () => {
    const afternoon = { startDate: new Date('2026-12-04T15:00:00.000Z'), acceptedAt: new Date('2026-12-03T12:00:00.000Z') };
    expect(decide(new Date('2026-12-03T15:00:00.000Z'), afternoon)).toBe(false);
    expect(decide(new Date('2026-12-04T11:45:00.000Z'), afternoon)).toBe(false);
    expect(decide(new Date('2026-12-04T12:00:00.000Z'), afternoon)).toBe(true);
  });

  it('skips a visit confirmed less than 24 hours ahead', () => {
    expect(
      decide(new Date('2026-12-04T06:00:00.000Z'), {
        startDate: new Date('2026-12-04T08:00:00.000Z'),
        acceptedAt: new Date('2026-12-03T12:00:00.000Z'),
      }),
    ).toBe(false);
  });

  it('waits for the morning instead of sending at night', () => {
    const early = { startDate: new Date('2026-12-05T06:00:00.000Z') };
    expect(decide(new Date('2026-12-04T06:00:00.000Z'), early)).toBe(false);
    expect(decide(new Date('2026-12-04T07:00:00.000Z'), early)).toBe(true);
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
