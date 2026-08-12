'use client';

import { cn } from '@/lib/utils';

export const APPOINTMENT_STEPS = [
  { number: 1, title: 'Service', subtitle: 'Choisissez les services' },
  { number: 2, title: 'Date & heure', subtitle: 'Sélectionnez un créneau' },
  { number: 3, title: 'Informations', subtitle: 'Vos coordonnées' },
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
    <div className="flex flex-col gap-2 sm:gap-0">
      <div className="overflow-x-auto pb-1">
        <div className="flex items-start justify-between sm:min-w-140">
          {steps.map((step, index) => {
            const isActive = step.number === currentStep;
            const isCompleted = step.number < currentStep;
            const isLast = index === steps.length - 1;

            return (
              <div
                key={step.number}
                className={cn('flex items-start', isLast ? 'flex-none sm:flex-1' : 'flex-1')}
              >
                <div className="flex flex-col items-center gap-2">
                  <div
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors sm:size-9',
                      isActive && 'bg-brand-red text-white',
                      isCompleted && 'bg-brand-red text-white',
                      !isActive && !isCompleted && 'bg-gray-100 text-gray-500',
                    )}
                  >
                    {step.number}
                  </div>
                  <div className="hidden flex-col items-center gap-0.5 text-center sm:flex">
                    <span
                      className={cn(
                        'text-sm font-semibold',
                        isActive || isCompleted ? 'text-brand-red' : 'text-gray-500',
                      )}
                    >
                      {step.title}
                    </span>
                    <span className="text-xs text-gray-500">{step.subtitle}</span>
                  </div>
                </div>

                {!isLast && (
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

      <div className="flex flex-col gap-0.5 text-center sm:hidden">
        <span className="text-sm font-semibold text-brand-red">
          Étape {currentStep} sur {steps.length} · {activeStep.title}
        </span>
        <span className="text-xs text-gray-500">{activeStep.subtitle}</span>
      </div>
    </div>
  );
}
