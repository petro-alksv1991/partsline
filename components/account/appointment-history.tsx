'use client';

import Link from 'next/link';
import moment from 'moment';
import {
  CalendarCheck,
  CalendarClock,
  CalendarX2,
  Car,
  Clock,
  Phone,
} from 'lucide-react';
import type { PendingAppointmentItem } from '@/actions/appointment.action';
import { cn } from '@/lib/utils';
import { toBusinessTime } from '@/utils/common/business-time.utils';
import { buttonVariants } from '@/components/ui/button';

moment.locale('fr');

type AppointmentHistoryProps = {
  appointments: PendingAppointmentItem[];
};

function getStatusMeta(status: PendingAppointmentItem['status']) {
  if (status === 'ACCEPTED') {
    return {
      label: 'Confirmé',
      Icon: CalendarCheck,
      className: 'bg-green-100 text-green-800 border-green-200',
    };
  }

  if (status === 'REJECTED') {
    return {
      label: 'Refusé',
      Icon: CalendarX2,
      className: 'bg-red-100 text-red-800 border-red-200',
    };
  }

  return {
    label: 'En attente',
    Icon: Clock,
    className: 'bg-amber-100 text-amber-800 border-amber-200',
  };
}

export function AppointmentHistory({ appointments }: AppointmentHistoryProps) {
  const now = Date.now();

  if (appointments.length === 0) {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-semibold text-gray-900">Mes rendez-vous</h2>
        <div className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white p-10 text-center shadow-sm">
          <CalendarClock className="h-10 w-10 text-gray-300" />
          <p className="text-sm text-gray-500">Aucun rendez-vous pour le moment.</p>
          <Link
            href="/account/make-appointment"
            className={buttonVariants({ size: 'lg' })}
          >
            Prendre rendez-vous
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <h2 className="text-xl font-semibold text-gray-900">Mes rendez-vous</h2>
        <p className="text-xs text-gray-500">
          Les rendez-vous à venir sont mis en évidence
        </p>
      </div>

      <ul className="space-y-3">
        {appointments.map((appointment) => {
          const startDate = moment(toBusinessTime(appointment.startDate));
          const endDate = moment(toBusinessTime(appointment.endDate));
          const isUpcoming = new Date(appointment.endDate).getTime() >= now;
          const status = getStatusMeta(appointment.status);
          const StatusIcon = status.Icon;

          return (
            <li
              key={appointment.id}
              className={cn(
                'overflow-hidden rounded-xl border shadow-sm transition-colors',
                isUpcoming
                  ? 'border-sky-300 bg-sky-50 ring-1 ring-sky-200'
                  : 'border-gray-200 bg-white',
              )}
            >
              <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                      isUpcoming ? 'bg-sky-100' : 'bg-gray-100',
                    )}
                  >
                    <CalendarClock
                      className={cn(
                        'h-5 w-5',
                        isUpcoming ? 'text-sky-700' : 'text-gray-500',
                      )}
                    />
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p
                        className={cn(
                          'text-sm font-semibold capitalize',
                          isUpcoming ? 'text-sky-950' : 'text-gray-900',
                        )}
                      >
                        {startDate.format('dddd D MMMM YYYY')}
                      </p>
                      {isUpcoming && (
                        <span className="inline-flex items-center rounded-full border border-sky-300 bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                          À venir
                        </span>
                      )}
                    </div>

                    <p
                      className={cn(
                        'text-sm font-medium',
                        isUpcoming ? 'text-sky-900' : 'text-gray-700',
                      )}
                    >
                      {startDate.format('HH:mm')} – {endDate.format('HH:mm')}
                    </p>

                    {appointment.serviceTypeName && (
                      <p className="text-sm text-gray-700">{appointment.serviceTypeName}</p>
                    )}

                    <div className="flex flex-col gap-1 pt-0.5 text-xs text-gray-600 sm:flex-row sm:flex-wrap sm:gap-x-4">
                      <span className="inline-flex items-center gap-1.5">
                        <Car className="h-3.5 w-3.5 shrink-0" />
                        {appointment.carNumber}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 shrink-0" />
                        {appointment.phone}
                      </span>
                    </div>
                  </div>
                </div>

                <span
                  className={cn(
                    'inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
                    status.className,
                  )}
                >
                  <StatusIcon className="h-3.5 w-3.5" />
                  {status.label}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
