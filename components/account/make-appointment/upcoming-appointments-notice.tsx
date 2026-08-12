'use client';

import moment from 'moment';
import { CalendarCheck, Clock } from 'lucide-react';
import type { PendingAppointmentItem } from '@/actions/appointment.action';
import { cn } from '@/lib/utils';
import { toBusinessTime } from '@/utils/common/business-time.utils';
import {
  isConfirmedAppointment,
  isStaffCreatedAppointment,
} from '@/utils/common/appointment-status.utils';

moment.locale('fr');

type UpcomingAppointmentsNoticeProps = {
  appointments: PendingAppointmentItem[];
};

export function UpcomingAppointmentsNotice({ appointments }: UpcomingAppointmentsNoticeProps) {
  if (appointments.length === 0) {
    return null;
  }

  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:gap-3 sm:p-4">
      <p className="text-sm font-semibold text-gray-900">
        {appointments.length > 1 ? 'Vos prochains rendez-vous' : 'Votre prochain rendez-vous'}
      </p>

      <ul className="flex flex-col gap-2">
        {appointments.map((appointment) => {
          const startDate = moment(toBusinessTime(appointment.startDate));
          const isConfirmed = isConfirmedAppointment(appointment);
          const Icon = isConfirmed ? CalendarCheck : Clock;
          const label = isStaffCreatedAppointment(appointment)
            ? 'Programmé par le garage'
            : isConfirmed
              ? 'Confirmé'
              : 'En attente de confirmation';

          return (
            <li
              key={appointment.id}
              className={cn(
                'flex items-start gap-2 rounded-xl border p-2.5 sm:p-3',
                isConfirmed ? 'border-green-200 bg-green-50' : 'border-amber-200 bg-amber-50',
              )}
            >
              <Icon
                className={cn(
                  'mt-0.5 size-4 shrink-0',
                  isConfirmed ? 'text-green-600' : 'text-amber-500',
                )}
                aria-hidden
              />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-sm leading-snug text-gray-900">
                  <span className="font-semibold capitalize">
                    {startDate.format('dddd D MMMM YYYY')}
                  </span>
                  {' à '}
                  <span className="font-semibold">{startDate.format('HH:mm')}</span>
                </p>
                <p className="text-xs leading-snug text-gray-600">
                  {appointment.serviceTypeName
                    ? `${appointment.serviceTypeName} — `
                    : ''}
                  {label}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
