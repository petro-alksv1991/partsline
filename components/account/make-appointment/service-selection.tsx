'use client';

import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ServiceTypeItem } from '@/actions/appointment.action';
import { MAX_APPOINTMENT_SERVICE_TYPES } from '@/utils/common/service-type.utils';

type ServiceSelectionProps = {
  serviceTypes: ServiceTypeItem[];
  selectedServiceIds: number[];
  onChange: (serviceIds: number[]) => void;
};

export function ServiceSelection({
  serviceTypes,
  selectedServiceIds,
  onChange,
}: ServiceSelectionProps) {
  const selectedCount = selectedServiceIds.length;
  const isMaxReached = selectedCount >= MAX_APPOINTMENT_SERVICE_TYPES;

  const handleToggle = (serviceId: number) => {
    if (selectedServiceIds.includes(serviceId)) {
      onChange(selectedServiceIds.filter((id) => id !== serviceId));
      return;
    }

    if (isMaxReached) {
      return;
    }

    onChange([...selectedServiceIds, serviceId]);
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="text-[15px] leading-tight font-bold whitespace-nowrap text-gray-900">
            1. Choisissez les services
          </h3>
          <p className="text-sm text-gray-500">
            Jusqu&apos;à {MAX_APPOINTMENT_SERVICE_TYPES} services ({selectedCount}/
            {MAX_APPOINTMENT_SERVICE_TYPES})
          </p>
        </div>
        <span className="shrink-0 rounded-md bg-[#FDE8E8] px-2.5 py-1 text-xs font-semibold text-brand-red">
          Sélectionnés : {selectedCount}/{MAX_APPOINTMENT_SERVICE_TYPES}
        </span>
      </div>

      {serviceTypes.length === 0 ? (
        <p className="text-sm text-gray-500">Aucun service disponible pour le moment.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {serviceTypes.map((service) => {
            const isSelected = selectedServiceIds.includes(service.id);
            const isDisabled = !isSelected && isMaxReached;

            return (
              <button
                key={service.id}
                type="button"
                onClick={() => handleToggle(service.id)}
                disabled={isDisabled}
                aria-pressed={isSelected}
                className={cn(
                  'flex w-full min-h-12 items-center gap-3 rounded-xl border bg-white px-3.5 py-3 text-left transition-colors',
                  isSelected
                    ? 'border-brand-red bg-red-50'
                    : 'border-gray-200 hover:border-gray-300',
                  isDisabled && 'cursor-not-allowed opacity-50 hover:border-gray-200',
                )}
              >
                {service.fileUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={service.fileUrl}
                    alt=""
                    width={40}
                    height={40}
                    className="size-10 shrink-0 rounded object-cover"
                  />
                )}
                <span className="min-w-0 flex-1 text-sm font-semibold text-gray-900">
                  {service.name}
                </span>
                <ChevronRight
                  className={cn(
                    'size-4 shrink-0',
                    isSelected ? 'text-brand-red' : 'text-gray-400',
                  )}
                />
                <span
                  aria-hidden
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-full border-2',
                    isSelected ? 'border-brand-red' : 'border-gray-300',
                  )}
                >
                  {isSelected && <span className="size-2.5 rounded-full bg-brand-red" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
