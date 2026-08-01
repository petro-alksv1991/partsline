import { describe, expect, it } from 'vitest';
import {
  combineBusinessDateAndTime,
  fromBusinessTime,
  toBusinessTime,
} from '../../utils/common/business-time.utils';

function wallClock(year: number, month: number, day: number, hours = 0, minutes = 0): Date {
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

describe('business time', () => {
  it('anchors a picked slot to the workshop timezone during summer time', () => {
    const start = combineBusinessDateAndTime(wallClock(2026, 8, 3), '12:00');

    expect(start.toISOString()).toBe('2026-08-03T10:00:00.000Z');
  });

  it('anchors a picked slot to the workshop timezone during winter time', () => {
    const start = combineBusinessDateAndTime(wallClock(2026, 1, 15), '09:30');

    expect(start.toISOString()).toBe('2026-01-15T08:30:00.000Z');
  });

  it('reads a stored instant back as the workshop wall clock', () => {
    const displayed = toBusinessTime('2026-08-03T10:00:00.000Z');

    expect(displayed.getFullYear()).toBe(2026);
    expect(displayed.getMonth()).toBe(7);
    expect(displayed.getDate()).toBe(3);
    expect(displayed.getHours()).toBe(12);
    expect(displayed.getMinutes()).toBe(0);
  });

  it('round-trips wall clock values on both sides of the daylight saving switch', () => {
    const samples = [
      wallClock(2026, 3, 28, 8, 0),
      wallClock(2026, 3, 29, 8, 0),
      wallClock(2026, 10, 24, 20, 0),
      wallClock(2026, 10, 25, 20, 0),
    ];

    for (const sample of samples) {
      expect(toBusinessTime(fromBusinessTime(sample)).getTime()).toBe(sample.getTime());
    }
  });
});
