'use client';

import moment from 'moment';
import { Calendar as CalendarIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Calendar } from '@/components/ui/calendar';
import { businessNow, toBusinessTime } from '@/utils/common/business-time.utils';
import type { BookedScheduleItem } from '@/actions/appointment.action';

moment.locale('fr');

const DEFAULT_SLOT_DURATION_MINUTES = 30;

const TIME_SLOTS = [
  '08:00',
  '08:30',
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
  '17:30',
  '18:00',
  '18:30',
  '19:00',
  '19:30',
  '20:00',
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

function isTimeSlotBooked(
  date: Date,
  time: string,
  bookedSlots: BookedSlot[],
  durationMinutes: number = DEFAULT_SLOT_DURATION_MINUTES,
): boolean {
  const [hours, minutes] = time.split(':').map(Number);
  const slotStart = moment(date).hour(hours).minute(minutes).second(0).millisecond(0);
  const slotEnd = slotStart.clone().add(durationMinutes, 'minutes');

  return bookedSlots.some(
    ({ start, end }) => slotStart.isBefore(end) && slotEnd.isAfter(start),
  );
}

function getAvailableTimeSlots(
  date: Date,
  bookedSlots: BookedSlot[],
  durationMinutes: number = DEFAULT_SLOT_DURATION_MINUTES,
): TimeSlot[] {
  return TIME_SLOTS.filter((time) => !isTimeSlotBooked(date, time, bookedSlots, durationMinutes));
}

function isDateFullyBooked(
  date: Date,
  bookedSlots: BookedSlot[],
  durationMinutes: number = DEFAULT_SLOT_DURATION_MINUTES,
): boolean {
  return getAvailableTimeSlots(date, bookedSlots, durationMinutes).length === 0;
}

function createIsDateDisabled(
  bookedSlots: BookedSlot[],
  durationMinutes: number = DEFAULT_SLOT_DURATION_MINUTES,
) {
  return (date: Date): boolean => {
    if (isPastOrSunday(date)) {
      return true;
    }

    return isDateFullyBooked(date, bookedSlots, durationMinutes);
  };
}

export type TimeSlot = (typeof TIME_SLOTS)[number];

export function isDateTimeStepComplete(
  selectedDate: Date | null,
  selectedTime: string | null,
  bookedSlots: BookedSlot[] = [],
  durationMinutes: number = DEFAULT_SLOT_DURATION_MINUTES,
): boolean {
  return (
    selectedDate !== null &&
    selectedTime !== null &&
    TIME_SLOTS.includes(selectedTime as TimeSlot) &&
    !isTimeSlotBooked(selectedDate, selectedTime, bookedSlots, durationMinutes)
  );
}

type DateTimeSelectionProps = {
  selectedDate: Date | null;
  selectedTime: string | null;
  bookedSlots: BookedSlot[];
  serviceDuration?: number;
  onDateChange: (date: Date) => void;
  onTimeChange: (time: string) => void;
};

export function DateTimeSelection({
  selectedDate,
  selectedTime,
  bookedSlots,
  serviceDuration = DEFAULT_SLOT_DURATION_MINUTES,
  onDateChange,
  onTimeChange,
}: DateTimeSelectionProps) {
  const isDateDisabled = createIsDateDisabled(bookedSlots, serviceDuration);
  const formattedSelectedDate = selectedDate
    ? moment(selectedDate).format('dddd D MMMM YYYY')
    : 'Sélectionnez une date';
  const formattedSelectedDateShort = selectedDate
    ? moment(selectedDate).format('ddd D MMM YYYY')
    : 'Sélectionnez une date';

  return (
    <section className="flex flex-col rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-6">
      <h3 className="mb-3 text-base font-bold text-gray-900 sm:mb-4 sm:text-lg">
        2. Sélectionnez une date et une heure
      </h3>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <div className="mx-auto w-full max-w-xs sm:max-w-sm lg:mx-0 lg:max-w-none">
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
            className="w-full rounded-lg border border-gray-200 p-1 [--cell-size:--spacing(6)] sm:p-3 sm:[--cell-size:--spacing(7)]"
          />
        </div>

        <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
          <div className="flex items-start gap-2 text-sm font-semibold capitalize text-gray-900">
            <CalendarIcon className="mt-0.5 size-4 shrink-0 text-brand-red" />
            <span className="min-w-0 leading-snug sm:hidden">{formattedSelectedDateShort}</span>
            <span className="hidden min-w-0 leading-snug sm:inline">{formattedSelectedDate}</span>
          </div>

          <div className="max-h-40 overflow-y-auto overscroll-contain pr-0.5 sm:max-h-none sm:overflow-visible">
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-3 sm:gap-2">
            {TIME_SLOTS.map((time) => {
              const isSelected = selectedTime === time;
              const isBooked =
                selectedDate !== null &&
                isTimeSlotBooked(selectedDate, time, bookedSlots, serviceDuration);
              const isDisabled = !selectedDate || isBooked;

              return (
                <button
                  key={time}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onTimeChange(time)}
                  className={cn(
                    'rounded-lg border px-1 py-2 text-xs font-medium transition-colors sm:px-2 sm:py-2.5 sm:text-sm',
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
      </div>
    </section>
  );
}
