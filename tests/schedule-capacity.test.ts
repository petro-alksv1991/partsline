import { describe, expect, it } from 'vitest';
import { isIntervalAtCapacity } from '../utils/common/schedule-capacity';

const hour = (value: number) => value * 60 * 60 * 1000;

describe('isIntervalAtCapacity', () => {
  it('leaves a slot open when one car is already booked', () => {
    expect(
      isIntervalAtCapacity([{ start: hour(9), end: hour(10) }], hour(9), hour(10)),
    ).toBe(false);
  });

  it('closes a slot when two cars already overlap it', () => {
    expect(
      isIntervalAtCapacity(
        [
          { start: hour(9), end: hour(10) },
          { start: hour(9), end: hour(10) },
        ],
        hour(9),
        hour(10),
      ),
    ).toBe(true);
  });

  it('treats a visit that ends as the next one starts as free', () => {
    expect(
      isIntervalAtCapacity(
        [
          { start: hour(9), end: hour(10) },
          { start: hour(10), end: hour(11) },
        ],
        hour(9),
        hour(11),
      ),
    ).toBe(false);
  });

  it('closes a longer visit that runs into an already full moment', () => {
    expect(
      isIntervalAtCapacity(
        [
          { start: hour(9), end: hour(11) },
          { start: hour(10), end: hour(12) },
        ],
        hour(9),
        hour(12),
      ),
    ).toBe(true);
  });

  it('ignores bookings that sit outside the requested time', () => {
    expect(
      isIntervalAtCapacity(
        [
          { start: hour(8), end: hour(9) },
          { start: hour(11), end: hour(12) },
        ],
        hour(9),
        hour(10),
      ),
    ).toBe(false);
  });
});
