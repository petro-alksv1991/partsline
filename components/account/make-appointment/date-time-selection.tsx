'use client';

import moment from 'moment';
import { Calendar as CalendarIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Calendar } from '@/components/ui/calendar';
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

export function getNextAvailableDate(): Date {
  const date = moment().startOf('day');

  while (date.day() === 0) {
    date.add(1, 'day');
  }

  return date.toDate();
}

function isPastOrSunday(date: Date): boolean {
  const day = moment(date).startOf('day');
  const today = moment().startOf('day');
  return day.isBefore(today, 'day') || day.day() === 0;
}

function isTimeSlotBooked(
  date: Date,
  time: string,
  bookedSchedules: BookedScheduleItem[],
  durationMinutes: number = DEFAULT_SLOT_DURATION_MINUTES,
): boolean {
  const [hours, minutes] = time.split(':').map(Number);
  const slotStart = moment(date).hour(hours).minute(minutes).second(0).millisecond(0);
  const slotEnd = slotStart.clone().add(durationMinutes, 'minutes');

  return bookedSchedules.some(
    ({ start, end }) =>
      slotStart.isBefore(moment(end)) && slotEnd.isAfter(moment(start)),
  );
}

function getAvailableTimeSlots(
  date: Date,
  bookedSchedules: BookedScheduleItem[],
  durationMinutes: number = DEFAULT_SLOT_DURATION_MINUTES,
): TimeSlot[] {
  return TIME_SLOTS.filter((time) => !isTimeSlotBooked(date, time, bookedSchedules, durationMinutes));
}

function isDateFullyBooked(
  date: Date,
  bookedSchedules: BookedScheduleItem[],
  durationMinutes: number = DEFAULT_SLOT_DURATION_MINUTES,
): boolean {
  return getAvailableTimeSlots(date, bookedSchedules, durationMinutes).length === 0;
}

function createIsDateDisabled(
  bookedSchedules: BookedScheduleItem[],
  durationMinutes: number = DEFAULT_SLOT_DURATION_MINUTES,
) {
  return (date: Date): boolean => {
    if (isPastOrSunday(date)) {
      return true;
    }

    return isDateFullyBooked(date, bookedSchedules, durationMinutes);
  };
}

export type TimeSlot = (typeof TIME_SLOTS)[number];

export function isDateTimeStepComplete(
  selectedDate: Date | null,
  selectedTime: string | null,
  bookedSchedules: BookedScheduleItem[] = [],
  durationMinutes: number = DEFAULT_SLOT_DURATION_MINUTES,
): boolean {
  return (
    selectedDate !== null &&
    selectedTime !== null &&
    TIME_SLOTS.includes(selectedTime as TimeSlot) &&
    !isTimeSlotBooked(selectedDate, selectedTime, bookedSchedules, durationMinutes)
  );
}

type DateTimeSelectionProps = {
  selectedDate: Date | null;
  selectedTime: string | null;
  bookedSchedules: BookedScheduleItem[];
  serviceDuration?: number;
  onDateChange: (date: Date) => void;
  onTimeChange: (time: string) => void;
};

export function DateTimeSelection({
  selectedDate,
  selectedTime,
  bookedSchedules,
  serviceDuration = DEFAULT_SLOT_DURATION_MINUTES,
  onDateChange,
  onTimeChange,
}: DateTimeSelectionProps) {
  const isDateDisabled = createIsDateDisabled(bookedSchedules, serviceDuration);
  const formattedSelectedDate = selectedDate
    ? moment(selectedDate).format('dddd D MMMM YYYY')
    : 'Sélectionnez une date';

  return (
    <section className="flex flex-1 flex-col rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <h3 className="mb-4 text-base font-bold text-gray-900 sm:text-lg">
        2. Sélectionnez une date et une heure
      </h3>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div>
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
            className="rounded-lg border border-gray-200 p-3"
          />
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 text-sm font-semibold capitalize text-gray-900">
            <CalendarIcon className="size-4 text-brand-red" />
            {formattedSelectedDate}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {TIME_SLOTS.map((time) => {
              const isSelected = selectedTime === time;
              const isBooked =
                selectedDate !== null &&
                isTimeSlotBooked(selectedDate, time, bookedSchedules, serviceDuration);
              const isDisabled = !selectedDate || isBooked;

              return (
                <button
                  key={time}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onTimeChange(time)}
                  className={cn(
                    'rounded-lg border px-2 py-2.5 text-sm font-medium transition-colors',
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
