'use client';

import { useCallback, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { AppointmentStepper } from '@/components/account/make-appointment/appointment-stepper';
import { ServiceSelection } from '@/components/account/make-appointment/service-selection';
import { DateTimeSelection, isDateTimeStepComplete } from '@/components/account/make-appointment/date-time-selection';
import { CustomerInfoForm } from '@/components/account/make-appointment/customer-info-form';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import type { AppointmentUserInfo, BookedScheduleItem, ServiceTypeItem } from '@/actions/appointment.action';
import type { CustomerInfoFormValues } from '@/validators/appointment.schema';

type MakeAppointmentFormProps = {
  serviceTypes: ServiceTypeItem[];
  bookedSchedules: BookedScheduleItem[];
  userInfo: AppointmentUserInfo;
};

export function MakeAppointmentForm({
  serviceTypes,
  bookedSchedules,
  userInfo,
}: MakeAppointmentFormProps) {
  const [step, setStep] = useState(1);
  const [selectedServiceId, setSelectedServiceId] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [customerInfo, setCustomerInfo] = useState<CustomerInfoFormValues>({
    appointmentName: userInfo.name,
    phone: userInfo.phone,
    carNumber: '',
  });
  const [isCustomerInfoValid, setIsCustomerInfoValid] = useState(false);

  const selectedService = serviceTypes.find((service) => service.id === selectedServiceId);
  const canProceedFromStep2 = isDateTimeStepComplete(
    selectedDate,
    selectedTime,
    bookedSchedules,
  );

  const handleDateChange = (date: Date) => {
    setSelectedDate(date);
    setSelectedTime(null);
  };

  const handleCustomerInfoChange = useCallback(
    (values: CustomerInfoFormValues, isValid: boolean) => {
      setCustomerInfo(values);
      setIsCustomerInfoValid(isValid);
    },
    [],
  );

  return (
    <div className="flex flex-col gap-6">
      <AppointmentStepper currentStep={step} />

      <div className="flex min-h-240 flex-col gap-4 lg:min-h-104">
        <div className="flex flex-1 flex-col gap-4">
          {step === 1 && (
            <ServiceSelection
              serviceTypes={serviceTypes}
              selectedServiceId={selectedServiceId}
              onSelect={setSelectedServiceId}
            />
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
                bookedSchedules={bookedSchedules}
                onDateChange={handleDateChange}
                onTimeChange={setSelectedTime}
              />
            </>
          )}

          {step === 3 && (
            <CustomerInfoForm
              defaultValues={customerInfo}
              onChange={handleCustomerInfoChange}
            />
          )}

          {step === 4 && (
            <section className="flex flex-1 flex-col rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
              <h3 className="mb-2 text-base font-bold text-gray-900 sm:text-lg">4. Confirmation</h3>
              <p className="text-sm text-gray-600">Récapitulatif à venir.</p>
            </section>
          )}
        </div>

        <div
          className={cn(
            'mt-auto flex w-full shrink-0 gap-3',
            step === 1 && 'justify-end',
            (step === 2 || step === 3) && 'justify-between',
          )}
        >
          {step === 1 && (
            <Button
              type="button"
              disabled={selectedServiceId === null}
              onClick={() => setStep(2)}
              className="h-10 gap-2 bg-brand-red px-6 text-white hover:bg-brand-red/90 disabled:opacity-50"
            >
              Suivant
              <ChevronRight className="size-4" />
            </Button>
          )}

          {step === 2 && (
            <>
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
            </>
          )}

          {step === 3 && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(2)}
                className="h-10 px-6"
              >
                Retour
              </Button>
              <Button
                type="button"
                disabled={!isCustomerInfoValid}
                onClick={() => setStep(4)}
                className="h-10 gap-2 bg-brand-red px-6 text-white hover:bg-brand-red/90 disabled:opacity-50"
              >
                Suivant
                <ChevronRight className="size-4" />
              </Button>
            </>
          )}

          {step === 4 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep(3)}
              className="h-10 px-6"
            >
              Retour
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
