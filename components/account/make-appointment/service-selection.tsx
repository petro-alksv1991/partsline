'use client';

import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ServiceTypeItem } from '@/actions/appointment.action';
import { MAX_APPOINTMENT_SERVICE_TYPES } from '@/utils/common/service-type.utils';

function isOtherService(name: string): boolean {
  return /autre|other/.test(name.toLowerCase());
}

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
    <section className="flex flex-col rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-6">
      <h3 className="mb-1 text-base font-bold text-gray-900 sm:text-lg">
        1. Choisissez les services
      </h3>
      <p className="mb-3 text-sm text-gray-600 sm:mb-4">
        Jusqu&apos;à {MAX_APPOINTMENT_SERVICE_TYPES} services ({selectedCount}/
        {MAX_APPOINTMENT_SERVICE_TYPES})
      </p>

      {serviceTypes.length === 0 ? (
        <p className="text-sm text-gray-500">Aucun service disponible pour le moment.</p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
          {serviceTypes.map((service) => {
            const isSelected = selectedServiceIds.includes(service.id);
            const isDisabled = !isSelected && isMaxReached;
            const fullWidth = isOtherService(service.name);

            return (
              <button
                key={service.id}
                type="button"
                onClick={() => handleToggle(service.id)}
                disabled={isDisabled}
                aria-pressed={isSelected}
                className={cn(
                  'flex w-full min-h-11 items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors active:scale-[0.99] sm:min-h-0 sm:px-4 sm:py-3.5',
                  fullWidth && 'sm:col-span-2',
                  isSelected
                    ? 'border-brand-red bg-red-50'
                    : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50',
                  isDisabled && 'cursor-not-allowed opacity-50 hover:border-gray-200 hover:bg-white',
                )}
              >
                <p className="min-w-0 flex-1 text-sm font-semibold leading-snug text-gray-900">
                  {service.name}
                </p>

                <ChevronRight
                  className={cn(
                    'size-4 shrink-0',
                    isSelected ? 'text-brand-red' : 'text-gray-400',
                  )}
                />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
