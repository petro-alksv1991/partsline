'use client';

import moment from 'moment';
import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Calendar } from '@/components/ui/calendar';
import { businessNow, toBusinessTime } from '@/utils/common/business-time.utils';
import { isIntervalAtCapacity } from '@/utils/common/schedule-capacity';
import type { BookedScheduleItem } from '@/actions/appointment.action';

moment.locale('fr');

const SLOT_DURATION_MINUTES = 30;

const TIME_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
  '13:00',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
] as const;

/** Booked range expressed as business-timezone wall clock. */
export type BookedSlot = {
  start: Date;
  end: Date;
};

export function toBookedSlots(bookedSchedules: BookedScheduleItem[]): BookedSlot[] {
  return bookedSchedules.map(({ start, end }) => ({
    start: toBusinessTime(start),
    end: toBusinessTime(end),
  }));
}

export function getNextAvailableDate(): Date {
  const date = moment(businessNow()).startOf('day');

  while (date.day() === 0) {
    date.add(1, 'day');
  }

  return date.toDate();
}

function isPastOrSunday(date: Date): boolean {
  const day = moment(date).startOf('day');
  const today = moment(businessNow()).startOf('day');
  return day.isBefore(today, 'day') || day.day() === 0;
}

/** A time stays open until two cars already overlap it. A longer service that
 * would run into a full moment is still refused by the server. */
function isTimeSlotBooked(date: Date, time: string, bookedSlots: BookedSlot[]): boolean {
  const [hours, minutes] = time.split(':').map(Number);
  const slotStart = moment(date).hour(hours).minute(minutes).second(0).millisecond(0);
  const slotEnd = slotStart.clone().add(SLOT_DURATION_MINUTES, 'minutes');

  return isIntervalAtCapacity(
    bookedSlots.map((slot) => ({ start: slot.start.getTime(), end: slot.end.getTime() })),
    slotStart.valueOf(),
    slotEnd.valueOf(),
  );
}

function getAvailableTimeSlots(date: Date, bookedSlots: BookedSlot[]): TimeSlot[] {
  return TIME_SLOTS.filter((time) => !isTimeSlotBooked(date, time, bookedSlots));
}

function isDateFullyBooked(date: Date, bookedSlots: BookedSlot[]): boolean {
  return getAvailableTimeSlots(date, bookedSlots).length === 0;
}

function createIsDateDisabled(bookedSlots: BookedSlot[]) {
  return (date: Date): boolean => {
    if (isPastOrSunday(date)) {
      return true;
    }

    return isDateFullyBooked(date, bookedSlots);
  };
}

export type TimeSlot = (typeof TIME_SLOTS)[number];

export function isDateTimeStepComplete(
  selectedDate: Date | null,
  selectedTime: string | null,
  bookedSlots: BookedSlot[] = [],
): boolean {
  return (
    selectedDate !== null &&
    selectedTime !== null &&
    TIME_SLOTS.includes(selectedTime as TimeSlot) &&
    !isTimeSlotBooked(selectedDate, selectedTime, bookedSlots)
  );
}

type DateTimeSelectionProps = {
  selectedDate: Date | null;
  selectedTime: string | null;
  bookedSlots: BookedSlot[];
  onDateChange: (date: Date) => void;
  onTimeChange: (time: string) => void;
};

export function DateTimeSelection({
  selectedDate,
  selectedTime,
  bookedSlots,
  onDateChange,
  onTimeChange,
}: DateTimeSelectionProps) {
  const isDateDisabled = createIsDateDisabled(bookedSlots);
  const formattedSelectedDate = selectedDate
    ? moment(selectedDate)
        .format('dddd D MMMM YYYY')
        .replace(/^\p{L}/u, (letter) => letter.toUpperCase())
    : null;

  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-base font-bold text-gray-900 sm:text-lg">
        2. Sélectionnez une date et une heure
      </h3>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(280px,380px)_minmax(0,1fr)] lg:gap-6">
        <div className="rounded-2xl border border-gray-200 bg-white p-2 shadow-sm sm:p-4">
          <Calendar
            mode="single"
            locale="fr"
            selected={selectedDate ?? undefined}
            defaultMonth={selectedDate ?? getNextAvailableDate()}
            disabled={isDateDisabled}
            onSelect={(date) => {
              if (date) {
                onDateChange(date);
              }
            }}
            className="w-full p-1 capitalize [--cell-size:--spacing(8)] sm:p-2 sm:[--cell-size:--spacing(9)] [&_button[data-selected-single=true]]:bg-brand-red [&_button[data-selected-single=true]]:text-white [&_button[data-selected-single=true]]:hover:bg-brand-red [&_button[data-selected-single=true]]:hover:text-white [&_span]:text-base [&_span]:font-bold"
          />
        </div>

        <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-gray-900 sm:text-base">
              <Clock className="size-4 shrink-0 text-brand-red" aria-hidden />
              Sélectionnez une heure
            </p>
            {formattedSelectedDate && (
              <p className="text-right text-xs font-semibold text-brand-red sm:text-sm">
                {formattedSelectedDate}
              </p>
            )}
          </div>

          <div className="grid grid-cols-4 gap-2">
            {TIME_SLOTS.map((time) => {
              const isSelected = selectedTime === time;
              const isBooked =
                selectedDate !== null && isTimeSlotBooked(selectedDate, time, bookedSlots);
              const isDisabled = !selectedDate || isBooked;

              return (
                <button
                  key={time}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onTimeChange(time)}
                  className={cn(
                    'rounded-lg border px-1 py-2.5 text-sm font-medium transition-colors',
                    isSelected
                      ? 'border-brand-red bg-brand-red text-white'
                      : 'border-gray-200 bg-white text-gray-900 hover:border-gray-300 hover:bg-gray-50',
                    isDisabled && 'cursor-not-allowed opacity-50',
                    isBooked && !isSelected && 'line-through',
                  )}
                >
                  {time}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
