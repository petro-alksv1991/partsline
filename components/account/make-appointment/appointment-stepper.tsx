'use client';

import { cn } from '@/lib/utils';

const STEPS = [
  { number: 1, title: 'Service', subtitle: 'Choisissez le service' },
  { number: 2, title: 'Date & heure', subtitle: 'Sélectionnez un créneau' },
  { number: 3, title: 'Informations', subtitle: 'Vos coordonnées' },
  { number: 4, title: 'Confirmation', subtitle: 'Récapitulatif & validation' },
] as const;

type AppointmentStepperProps = {
  currentStep: number;
};

export function AppointmentStepper({ currentStep }: AppointmentStepperProps) {
  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex min-w-[560px] items-start justify-between">
        {STEPS.map((step, index) => {
          const isActive = step.number === currentStep;
          const isCompleted = step.number < currentStep;

          return (
            <div key={step.number} className="flex flex-1 items-start">
              <div className="flex flex-col items-center gap-2">
                <div
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors',
                    isActive && 'bg-brand-red text-white',
                    isCompleted && 'bg-brand-red text-white',
                    !isActive && !isCompleted && 'bg-gray-100 text-gray-500',
                  )}
                >
                  {step.number}
                </div>
                <div className="flex flex-col items-center gap-0.5 text-center">
                  <span
                    className={cn(
                      'text-sm font-semibold',
                      isActive || isCompleted ? 'text-brand-red' : 'text-gray-500',
                    )}
                  >
                    {step.title}
                  </span>
                  <span className="hidden text-xs text-gray-500 sm:block">{step.subtitle}</span>
                </div>
              </div>

              {index < STEPS.length - 1 && (
                <div
                  className={cn(
                    'mx-2 mt-4 h-px flex-1',
                    step.number < currentStep ? 'bg-brand-red' : 'bg-gray-200',
                  )}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
