import type { NextRequest } from 'next/server';
import { getBookedSchedules } from '@/actions/appointment.action';
import { businessNow, combineBusinessDateAndTime } from '@/utils/common/business-time.utils';
import { isIntervalAtCapacity } from '@/utils/common/schedule-capacity';
import { errorMessage, fail, ok } from '@/lib/mobile/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Ті самі правила, що в components/account/make-appointment/date-time-selection.tsx:
// слоти кожні 30 хв 09:00–17:00 за часом Парижа, неділя вихідна, 2 пости (ємність 2).
const TIME_SLOTS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00',
  '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00',
];
const SLOT_MINUTES = 30;
const MAX_DAYS = 120;

const pad = (n: number) => String(n).padStart(2, '0');

/** Вільні дні та години на найближчі `days` днів. */
export async function GET(req: NextRequest) {
  const days = Math.min(MAX_DAYS, Math.max(1, Number(req.nextUrl.searchParams.get('days')) || 60));
  try {
    const booked = (await getBookedSchedules()).map((b) => ({
      start: new Date(b.start).getTime(),
      end: new Date(b.end).getTime(),
    }));
    const now = Date.now();
    const today = businessNow();
    today.setHours(0, 0, 0, 0);

    const result = [];
    for (let i = 0; i < days; i++) {
      const day = new Date(today);
      day.setDate(today.getDate() + i);
      const date = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
      const closed = day.getDay() === 0;
      const slots = closed
        ? []
        : TIME_SLOTS.map((time) => {
            const start = combineBusinessDateAndTime(day, time);
            const startMs = start.getTime();
            const full = isIntervalAtCapacity(booked, startMs, startMs + SLOT_MINUTES * 60_000);
            return { time, startDate: start.toISOString(), available: !full && startMs > now };
          });
      result.push({
        date,
        weekday: day.getDay(),
        closed,
        available: slots.some((s) => s.available),
        slots,
      });
    }
    return ok({ timeZone: 'Europe/Paris', days: result });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
