'use client';

import moment from 'moment';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { PendingAppointmentItem } from '@/actions/appointment.action';
import { cn } from '@/lib/utils';
import { toBusinessTime } from '@/utils/common/business-time.utils';

type ConfirmationStepProps = {
  appointment: PendingAppointmentItem;
};

const STATUS_CONFIG = {
  pending: {
    icon: Clock,
    iconClassName: 'text-amber-500',
    bgClassName: 'bg-amber-50 border-amber-200',
    title: 'En attente de confirmation',
    message:
      'Votre demande de rendez-vous a été enregistrée. Veuillez patienter pendant que notre équipe confirme votre créneau.',
  },
  ACCEPTED: {
    icon: CheckCircle2,
    iconClassName: 'text-green-600',
    bgClassName: 'bg-green-50 border-green-200',
    title: 'Rendez-vous confirmé',
    message:
      "Votre rendez-vous a été accepté. Nous vous attendons à la date et l'heure prévues.",
  },
  REJECTED: {
    icon: XCircle,
    iconClassName: 'text-red-600',
    bgClassName: 'bg-red-50 border-red-200',
    title: 'Demande refusée',
    message:
      'Votre demande de rendez-vous a été refusée. Veuillez nous contacter ou choisir un autre créneau.',
  },
} as const;

export function ConfirmationStep({ appointment }: ConfirmationStepProps) {
  const statusKey = appointment.status ?? 'pending';
  const config = STATUS_CONFIG[statusKey];
  const Icon = config.icon;
  const startDate = moment(toBusinessTime(appointment.startDate));

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:gap-4 sm:p-6">
      <h3 className="text-base font-bold text-gray-900 sm:text-lg">4. Confirmation</h3>

      <div
        className={cn(
          'flex flex-col items-center gap-3 rounded-xl border p-4 text-center sm:p-6',
          config.bgClassName,
        )}
      >
        <Icon className={cn('size-10 sm:size-12', config.iconClassName)} aria-hidden />
        <div className="flex flex-col gap-1">
          <p className="text-base font-semibold text-gray-900">{config.title}</p>
          <p className="text-sm leading-relaxed text-gray-700">{config.message}</p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 sm:p-4">
        <p className="mb-3 text-sm font-semibold text-gray-900">Récapitulatif</p>
        <dl className="grid gap-2.5 text-sm">
          {appointment.serviceTypeName && (
            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-gray-600">
                {appointment.serviceTypeIds.length > 1 ? 'Services' : 'Service'}
              </dt>
              <dd className="font-medium break-words text-gray-900 sm:text-right">
                {appointment.serviceTypeName}
              </dd>
            </div>
          )}
          <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
            <dt className="shrink-0 text-gray-600">Date</dt>
            <dd className="font-medium text-gray-900 sm:text-right">{startDate.format('DD/MM/YYYY')}</dd>
          </div>
          <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
            <dt className="shrink-0 text-gray-600">Heure</dt>
            <dd className="font-medium text-gray-900 sm:text-right">{startDate.format('HH:mm')}</dd>
          </div>
          <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
            <dt className="shrink-0 text-gray-600">Nom</dt>
            <dd className="font-medium break-words text-gray-900 sm:text-right">{appointment.name}</dd>
          </div>
          <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
            <dt className="shrink-0 text-gray-600">Téléphone</dt>
            <dd className="font-medium text-gray-900 sm:text-right">{appointment.phone}</dd>
          </div>
          <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
            <dt className="shrink-0 text-gray-600">Immatriculation</dt>
            <dd className="font-medium text-gray-900 sm:text-right">{appointment.carNumber}</dd>
          </div>
        </dl>
      </div>

      {statusKey === 'pending' && (
        <p className="text-center text-xs text-gray-500">
          Cette page se mettra à jour automatiquement dès que notre équipe aura traité votre demande.
        </p>
      )}
    </section>
  );
}
