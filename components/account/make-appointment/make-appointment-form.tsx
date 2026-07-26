'use client';

import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { AppointmentStepper } from '@/components/account/make-appointment/appointment-stepper';
import { ServiceSelection } from '@/components/account/make-appointment/service-selection';
import { DateTimeSelection, isDateTimeStepComplete } from '@/components/account/make-appointment/date-time-selection';
import { Button } from '@/components/ui/button';
import type { ServiceTypeItem } from '@/actions/appointment.action';

type MakeAppointmentFormProps = {
  serviceTypes: ServiceTypeItem[];
};

export function MakeAppointmentForm({ serviceTypes }: MakeAppointmentFormProps) {
  const [step, setStep] = useState(1);
  const [selectedServiceId, setSelectedServiceId] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);

  const selectedService = serviceTypes.find((service) => service.id === selectedServiceId);
  const canProceedFromStep2 = isDateTimeStepComplete(selectedDate, selectedTime);

  const handleDateChange = (date: Date) => {
    setSelectedDate(date);
    setSelectedTime(null);
  };

  return (
    <>
      <AppointmentStepper currentStep={step} />

      {step === 1 && (
        <>
          <ServiceSelection
            serviceTypes={serviceTypes}
            selectedServiceId={selectedServiceId}
            onSelect={setSelectedServiceId}
          />

          <div className="flex justify-end">
            <Button
              type="button"
              disabled={selectedServiceId === null}
              onClick={() => setStep(2)}
              className="h-10 gap-2 bg-brand-red px-6 text-white hover:bg-brand-red/90 disabled:opacity-50"
            >
              Suivant
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          {selectedService && (
            <p className="text-sm text-gray-600">
              Service sélectionné :{' '}
              <span className="font-semibold text-gray-900">{selectedService.name}</span>
            </p>
          )}

          <DateTimeSelection
            selectedDate={selectedDate}
            selectedTime={selectedTime}
            onDateChange={handleDateChange}
            onTimeChange={setSelectedTime}
          />

          <div className="flex justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep(1)}
              className="h-10 px-6"
            >
              Retour
            </Button>
            <Button
              type="button"
              disabled={!canProceedFromStep2}
              onClick={() => setStep(3)}
              className="h-10 gap-2 bg-brand-red px-6 text-white hover:bg-brand-red/90 disabled:opacity-50"
            >
              Suivant
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </>
      )}

      {step === 3 && (
        <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
          <h3 className="mb-2 text-base font-bold text-gray-900 sm:text-lg">3. Confirmation</h3>
          <p className="text-sm text-gray-600">Récapitulatif à venir.</p>

          <div className="mt-6 flex justify-start">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep(2)}
              className="h-10 px-6"
            >
              Retour
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
