'use client';

import {
  ChevronRight,
  Cog,
  Disc3,
  Laptop,
  MoreHorizontal,
  MoveHorizontal,
  Snowflake,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type ServiceOption = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  fullWidth?: boolean;
};

export const SERVICE_OPTIONS: ServiceOption[] = [
  {
    id: 'general',
    title: 'Entretien général',
    description: 'Vidange, filtres, contrôles',
    icon: Wrench,
  },
  {
    id: 'mechanical',
    title: 'Réparation mécanique',
    description: 'Moteur, transmission, échappement',
    icon: Cog,
  },
  {
    id: 'brakes',
    title: 'Système de freinage',
    description: 'Plaquettes, disques, liquide de frein',
    icon: Disc3,
  },
  {
    id: 'ac',
    title: 'Climatisation',
    description: 'Recharge, réparation, entretien',
    icon: Snowflake,
  },
  {
    id: 'alignment',
    title: 'Géométrie / Parallélisme',
    description: 'Réglage des angles de roues',
    icon: MoveHorizontal,
  },
  {
    id: 'diagnostic',
    title: 'Diagnostic électronique',
    description: 'Lecture de défauts, diagnostics',
    icon: Laptop,
  },
  {
    id: 'other',
    title: 'Autre service',
    description: 'Vous ne trouvez pas votre service ?',
    icon: MoreHorizontal,
    fullWidth: true,
  },
];

type ServiceSelectionProps = {
  selectedServiceId: string | null;
  onSelect: (serviceId: string) => void;
};

export function ServiceSelection({ selectedServiceId, onSelect }: ServiceSelectionProps) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <h3 className="mb-4 text-base font-bold text-gray-900 sm:text-lg">
        1. Choisissez le service
      </h3>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {SERVICE_OPTIONS.map((service) => {
          const Icon = service.icon;
          const isSelected = selectedServiceId === service.id;

          return (
            <button
              key={service.id}
              type="button"
              onClick={() => onSelect(service.id)}
              className={cn(
                'flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors',
                service.fullWidth && 'sm:col-span-2',
                isSelected
                  ? 'border-brand-red bg-red-50'
                  : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50',
              )}
            >
              <div
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-full',
                  isSelected ? 'bg-brand-red/10 text-brand-red' : 'bg-gray-100 text-gray-600',
                )}
              >
                <Icon className="size-5" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-gray-900">{service.title}</p>
                <p className="text-xs text-gray-500 sm:text-sm">{service.description}</p>
              </div>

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
    </section>
  );
}
