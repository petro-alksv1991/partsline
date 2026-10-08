'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export const APPOINTMENT_STEPS = [
  { number: 1, title: 'Service', subtitle: 'Choisissez les services' },
  { number: 2, title: 'Date & heure', subtitle: 'Sélectionnez un créneau' },
  { number: 3, title: 'Vos informations', subtitle: 'Vos coordonnées' },
  { number: 4, title: 'Confirmation', subtitle: 'Récapitulatif & validation' },
] as const;

export type AppointmentStep = {
  number: number;
  title: string;
  subtitle: string;
};

type AppointmentStepperProps = {
  currentStep: number;
  steps?: readonly AppointmentStep[];
};

export function AppointmentStepper({
  currentStep,
  steps = APPOINTMENT_STEPS,
}: AppointmentStepperProps) {
  const activeStep = steps.find((step) => step.number === currentStep) ?? steps[0];

  return (
    <div className="flex flex-col gap-4">
      <div className={cn('grid', steps.length === 3 ? 'grid-cols-3' : 'grid-cols-4')}>
        {steps.map((step, index) => {
          const isActive = step.number === currentStep;
          const isCompleted = step.number < currentStep;
          const isLast = index === steps.length - 1;

          return (
            <div key={step.number} className="relative flex flex-col items-center">
              {!isLast && (
                <div
                  className={cn(
                    'absolute top-4 left-1/2 h-px w-full',
                    isCompleted ? 'bg-brand-red' : 'bg-gray-200',
                  )}
                />
              )}
              <div
                className={cn(
                  'relative z-10 flex size-8 items-center justify-center rounded-full text-sm font-semibold',
                  isActive || isCompleted
                    ? 'bg-brand-red text-white'
                    : 'bg-gray-100 text-gray-400',
                )}
              >
                {isCompleted ? <Check className="size-4" strokeWidth={3} /> : step.number}
              </div>
              <span
                className={cn(
                  'mt-1.5 px-0.5 text-center text-[11px] leading-tight font-medium sm:text-xs',
                  isActive || isCompleted ? 'text-brand-red' : 'text-gray-400',
                )}
              >
                {step.title}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-0.5 text-center">
        <span className="text-sm font-bold text-brand-red sm:text-base">
          Étape {currentStep} sur {steps.length} · {activeStep.title}
        </span>
        <span className="text-sm text-gray-500">{activeStep.subtitle}</span>
      </div>
    </div>
  );
}
