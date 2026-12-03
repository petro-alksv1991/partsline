import { describe, expect, it } from 'vitest';
import {
  confirmationSmsText,
  DAY_MS,
  formatAppointmentSmsWhen,
  rejectionSmsText,
  reminderSmsText,
  shouldSendAppointmentReminder,
  tomorrowBusinessWindow,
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

describe('tomorrowBusinessWindow', () => {
  it('covers the next calendar day in Europe/Paris, including daylight saving', () => {
    expect(tomorrowBusinessWindow(new Date('2026-12-03T11:00:00.000Z'))).toEqual({
      start: new Date('2026-12-03T23:00:00.000Z'),
      end: new Date('2026-12-04T23:00:00.000Z'),
    });
    expect(tomorrowBusinessWindow(new Date('2026-07-03T10:00:00.000Z'))).toEqual({
      start: new Date('2026-07-03T22:00:00.000Z'),
      end: new Date('2026-07-04T22:00:00.000Z'),
    });
  });
});

describe('shouldSendAppointmentReminder', () => {
  const start = new Date('2026-12-04T13:30:00.000Z');
  const acceptedEarly = new Date(start.getTime() - 3 * DAY_MS);
  const noonBefore = new Date('2026-12-03T11:00:00.000Z');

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

  it('sends for a visit on the next calendar day in Europe/Paris', () => {
    expect(decide(noonBefore)).toBe(true);
    expect(decide(new Date('2026-12-03T00:30:00.000Z'))).toBe(true);
    expect(
      decide(noonBefore, { startDate: new Date('2026-12-04T07:00:00.000Z') }),
    ).toBe(true);
  });

  it('waits while the visit is still the day after tomorrow', () => {
    expect(decide(new Date('2026-12-02T22:00:00.000Z'))).toBe(false);
  });

  it('does not send once that calendar day has started', () => {
    expect(decide(new Date('2026-12-04T08:00:00.000Z'))).toBe(false);
  });

  it('skips a visit confirmed less than 24 hours before it starts', () => {
    expect(
      decide(noonBefore, {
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
