/**
 * Appointments happen at the workshop, so their date and time are always
 * expressed in the workshop timezone, never in the timezone of the browser or
 * of the server (UTC in production).
 *
 * Instants are stored in the database as UTC. In the UI they are handled as
 * "wall clock" dates: plain Date objects whose *local* fields carry the
 * business timezone reading, so that pickers, calendars and formatters keep
 * working with their usual local-time semantics.
 */

export const BUSINESS_TIME_ZONE = 'Europe/Paris';

const MINUTE_MS = 60_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);

  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, formatter);
  }

  return formatter;
}

function getZoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = getFormatter(timeZone).formatToParts(instant);
  const field = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);

  const wallClockAsUtc = Date.UTC(
    field('year'),
    field('month') - 1,
    field('day'),
    // Some ICU versions render midnight as hour 24 when hour12 is disabled.
    field('hour') % 24,
    field('minute'),
    field('second'),
  );

  return wallClockAsUtc - (instant.getTime() - instant.getMilliseconds());
}

export function toZonedWallClock(instant: Date | string, timeZone: string): Date {
  const date = instant instanceof Date ? instant : new Date(instant);
  const shifted = new Date(date.getTime() + getZoneOffsetMs(date, timeZone));

  return new Date(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate(),
    shifted.getUTCHours(),
    shifted.getUTCMinutes(),
    shifted.getUTCSeconds(),
    shifted.getUTCMilliseconds(),
  );
}

export function fromZonedWallClock(wallClock: Date, timeZone: string): Date {
  const wallClockAsUtc = Date.UTC(
    wallClock.getFullYear(),
    wallClock.getMonth(),
    wallClock.getDate(),
    wallClock.getHours(),
    wallClock.getMinutes(),
    wallClock.getSeconds(),
    wallClock.getMilliseconds(),
  );

  // The offset depends on the instant we are looking for, so resolve it once
  // against an approximation and then against the candidate itself to stay
  // correct across daylight saving switches.
  const approximation = new Date(
    wallClockAsUtc - getZoneOffsetMs(new Date(wallClockAsUtc), timeZone),
  );

  return new Date(wallClockAsUtc - getZoneOffsetMs(approximation, timeZone));
}

export function toBusinessTime(instant: Date | string): Date {
  return toZonedWallClock(instant, BUSINESS_TIME_ZONE);
}

export function fromBusinessTime(wallClock: Date): Date {
  return fromZonedWallClock(wallClock, BUSINESS_TIME_ZONE);
}

export function businessNow(): Date {
  return toBusinessTime(new Date());
}

export function combineBusinessDateAndTime(date: Date, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  const wallClock = new Date(date);
  wallClock.setHours(hours, minutes, 0, 0);

  return fromBusinessTime(wallClock);
}

export function addMinutes(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() + minutes * MINUTE_MS);
}
