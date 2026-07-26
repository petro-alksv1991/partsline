'use client';

import { useEffect, useMemo, useState } from 'react';
import moment, { type Moment } from 'moment';
import 'moment/locale/fr';
import { Calendar, ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

moment.locale('fr');

const CALENDAR_DAYS = 42;
const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const TIME_SLOTS = ['08:00', '09:00', '10:00', '11:00', '14:00', '15:00', '16:00', '17:00', '18:00'];

function getNextAvailableDate(): Date {
  const date = moment().startOf('day');

  while (date.day() === 0) {
    date.add(1, 'day');
  }

  return date.toDate();
}

function isDateAvailable(day: Moment): boolean {
  const today = moment().startOf('day');
  return day.isSameOrAfter(today, 'day') && day.day() !== 0;
}

type DateTimeSelectionProps = {
  selectedDate: Date | null;
  selectedTime: string | null;
  onDateChange: (date: Date) => void;
  onTimeChange: (time: string) => void;
};

export function DateTimeSelection({
  selectedDate,
  selectedTime,
  onDateChange,
  onTimeChange,
}: DateTimeSelectionProps) {
  const [viewMonth, setViewMonth] = useState(() =>
    moment(selectedDate ?? getNextAvailableDate()),
  );

  useEffect(() => {
    if (selectedDate) {
      setViewMonth(moment(selectedDate));
    }
  }, [selectedDate]);

  const days = useMemo(() => {
    const monthStart = viewMonth.clone().startOf('month');
    const gridStart = monthStart.clone().startOf('isoWeek');
    return Array.from({ length: CALENDAR_DAYS }, (_, index) =>
      gridStart.clone().add(index, 'days'),
    );
  }, [viewMonth]);

  const formattedSelectedDate = selectedDate
    ? moment(selectedDate).format('dddd D MMMM YYYY')
    : 'Sélectionnez une date';

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <h3 className="mb-4 text-base font-bold text-gray-900 sm:text-lg">
        2. Sélectionnez une date et une heure
      </h3>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div>
          <div className="mb-4 flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setViewMonth((current) => current.clone().subtract(1, 'month'))}
              aria-label="Mois précédent"
            >
              <ChevronLeft />
            </Button>
            <span className="text-sm font-semibold capitalize text-gray-900">
              {viewMonth.format('MMMM YYYY')}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setViewMonth((current) => current.clone().add(1, 'month'))}
              aria-label="Mois suivant"
            >
              <ChevronRight />
            </Button>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((weekday) => (
              <div
                key={weekday}
                className="py-1 text-center text-xs font-medium text-gray-500"
              >
                {weekday}
              </div>
            ))}

            {days.map((day) => {
              const available = isDateAvailable(day);
              const isSelected =
                !!selectedDate && moment(selectedDate).isSame(day, 'day');
              const isOutside = !day.isSame(viewMonth, 'month');

              return (
                <button
                  key={day.format('YYYY-MM-DD')}
                  type="button"
                  disabled={!available}
                  onClick={() => onDateChange(day.toDate())}
                  className={cn(
                    'mx-auto flex size-9 items-center justify-center rounded-full text-sm transition-colors',
                    isOutside && 'text-gray-300',
                    !isOutside && !available && 'cursor-not-allowed text-gray-300',
                    !isOutside &&
                      available &&
                      !isSelected &&
                      'bg-red-50 text-gray-900 hover:bg-red-100',
                    isSelected && 'bg-brand-red font-semibold text-white',
                  )}
                >
                  {day.date()}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center gap-2 text-xs text-gray-500">
            <span className="size-2.5 rounded-full bg-brand-red" />
            Date sélectionnée
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 text-sm font-semibold capitalize text-gray-900">
            <Calendar className="size-4 text-brand-red" />
            {formattedSelectedDate}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {TIME_SLOTS.map((time) => {
              const isSelected = selectedTime === time;

              return (
                <button
                  key={time}
                  type="button"
                  disabled={!selectedDate}
                  onClick={() => onTimeChange(time)}
                  className={cn(
                    'rounded-lg border px-2 py-2.5 text-sm font-medium transition-colors',
                    isSelected
                      ? 'border-brand-red bg-brand-red text-white'
                      : 'border-gray-200 bg-white text-gray-900 hover:border-gray-300 hover:bg-gray-50',
                    !selectedDate && 'cursor-not-allowed opacity-50',
                  )}
                >
                  {time}
                </button>
              );
            })}
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-gray-50 px-4 py-3">
            <Info className="mt-0.5 size-4 shrink-0 text-gray-500" />
            <div className="text-sm text-gray-600">
              <p>
                <span className="font-semibold text-gray-900">Durée estimée : 1h30</span>
              </p>
              <p className="mt-0.5 text-xs sm:text-sm">
                Vous pourrez ajouter des notes à l&apos;étape suivante.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export { getNextAvailableDate };
