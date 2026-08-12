'use client';

import { useCallback, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { CheckCircle2, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import {
  APPOINTMENT_STEPS,
  AppointmentStepper,
} from '@/components/account/make-appointment/appointment-stepper';
import { ServiceSelection } from '@/components/account/make-appointment/service-selection';
import {
  DateTimeSelection,
  isDateTimeStepComplete,
  toBookedSlots,
} from '@/components/account/make-appointment/date-time-selection';
import { CustomerInfoForm } from '@/components/account/make-appointment/customer-info-form';
import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { createGuestAppointment, getBookedSchedules } from '@/actions/appointment.action';
import type { BookedScheduleItem, ServiceTypeItem } from '@/actions/appointment.action';
import type { CustomerInfoFormValues } from '@/validators/appointment.schema';
import { combineBusinessDateAndTime } from '@/utils/common/business-time.utils';
import { Status } from '@/utils/common/status-action.utils';
import { joinServiceTypeNames } from '@/utils/common/service-type.utils';

const GUEST_STEPS = APPOINTMENT_STEPS.slice(0, 3);

const EMPTY_CUSTOMER_INFO: CustomerInfoFormValues = {
  appointmentName: '',
  phone: '',
  carNumber: '',
  description: '',
};

type GuestAppointmentFormProps = {
  serviceTypes: ServiceTypeItem[];
  bookedSchedules: BookedScheduleItem[];
};

export function GuestAppointmentForm({
  serviceTypes,
  bookedSchedules: initialBookedSchedules,
}: GuestAppointmentFormProps) {
  const [step, setStep] = useState(1);
  const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [customerInfo, setCustomerInfo] = useState<CustomerInfoFormValues>(EMPTY_CUSTOMER_INFO);
  const [isCustomerInfoValid, setIsCustomerInfoValid] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [bookedSchedules, setBookedSchedules] =
    useState<BookedScheduleItem[]>(initialBookedSchedules);
  const [isPending, startTransition] = useTransition();

  const bookedSlots = useMemo(() => toBookedSlots(bookedSchedules), [bookedSchedules]);
  const selectedServices = serviceTypes.filter((service) =>
    selectedServiceIds.includes(service.id),
  );
  const selectedServiceNames = joinServiceTypeNames(selectedServices);
  const canProceedFromStep2 = isDateTimeStepComplete(selectedDate, selectedTime, bookedSlots);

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

  const handleSubmit = () => {
    if (
      selectedServiceIds.length === 0 ||
      selectedDate === null ||
      selectedTime === null ||
      !isCustomerInfoValid
    ) {
      return;
    }

    startTransition(async () => {
      const result = await createGuestAppointment({
        serviceTypeIds: selectedServiceIds,
        startDate: combineBusinessDateAndTime(selectedDate, selectedTime).toISOString(),
        ...customerInfo,
      });

      if (result.status === Status.SUCCESS) {
        setIsSubmitted(true);
        return;
      }

      toast.error(result.message);
    });
  };

  const handleReset = () => {
    void getBookedSchedules().then(setBookedSchedules);
    setIsSubmitted(false);
    setStep(1);
    setSelectedServiceIds([]);
    setSelectedDate(null);
    setSelectedTime(null);
    setCustomerInfo(EMPTY_CUSTOMER_INFO);
    setIsCustomerInfoValid(false);
  };

  if (isSubmitted) {
    return (
      <section className="flex flex-col items-center gap-3 rounded-2xl border border-green-200 bg-green-50 p-4 text-center shadow-sm sm:gap-4 sm:p-6">
        <CheckCircle2 className="size-10 text-green-600 sm:size-12" aria-hidden />
        <div className="flex flex-col gap-1">
          <p className="text-base font-semibold text-gray-900">Demande envoyée</p>
          <p className="text-sm leading-relaxed text-gray-700">
            Votre demande de rendez-vous a bien été enregistrée. Notre équipe vous contactera par
            téléphone pour confirmer votre créneau.
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={handleReset}
            className="h-11 w-full px-6 sm:h-10 sm:w-auto"
          >
            Nouvelle demande
          </Button>
          <Link
            href="/"
            className={cn(
              buttonVariants(),
              'h-11 w-full bg-brand-red px-6 text-white hover:bg-brand-red/90 sm:h-10 sm:w-auto',
            )}
          >
            Retour à l&apos;accueil
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <AppointmentStepper currentStep={step} steps={GUEST_STEPS} />

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-4">
          {step === 1 && (
            <ServiceSelection
              serviceTypes={serviceTypes}
              selectedServiceIds={selectedServiceIds}
              onChange={setSelectedServiceIds}
            />
          )}

          {step === 2 && (
            <>
              {selectedServiceNames && (
                <p className="text-sm leading-snug text-gray-600">
                  {selectedServices.length > 1 ? 'Services sélectionnés' : 'Service sélectionné'} :{' '}
                  <span className="font-semibold text-gray-900">{selectedServiceNames}</span>
                </p>
              )}

              <DateTimeSelection
                selectedDate={selectedDate}
                selectedTime={selectedTime}
                bookedSlots={bookedSlots}
                onDateChange={handleDateChange}
                onTimeChange={setSelectedTime}
              />
            </>
          )}

          {step === 3 && (
            <CustomerInfoForm defaultValues={customerInfo} onChange={handleCustomerInfoChange} />
          )}
        </div>

        <div
          className={cn(
            'flex w-full shrink-0 gap-2 sm:gap-3',
            step === 1 && 'flex-col sm:flex-row sm:justify-end',
            step !== 1 && 'flex-col-reverse sm:flex-row sm:justify-between',
          )}
        >
          {step === 1 && (
            <Button
              type="button"
              disabled={selectedServiceIds.length === 0}
              onClick={() => setStep(2)}
              className="h-11 w-full gap-2 bg-brand-red px-6 text-white hover:bg-brand-red/90 disabled:opacity-50 sm:h-10 sm:w-auto"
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
                className="h-11 w-full px-6 sm:h-10 sm:w-auto"
              >
                Retour
              </Button>
              <Button
                type="button"
                disabled={!canProceedFromStep2}
                onClick={() => setStep(3)}
                className="h-11 w-full gap-2 bg-brand-red px-6 text-white hover:bg-brand-red/90 disabled:opacity-50 sm:h-10 sm:w-auto"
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
                className="h-11 w-full px-6 sm:h-10 sm:w-auto"
              >
                Retour
              </Button>
              <Button
                type="button"
                disabled={!isCustomerInfoValid || isPending}
                onClick={handleSubmit}
                className="h-11 w-full gap-2 bg-brand-red px-6 text-white hover:bg-brand-red/90 disabled:opacity-50 sm:h-10 sm:w-auto"
              >
                {isPending ? (
                  <>
                    <Spinner className="size-4" />
                    Enregistrement...
                  </>
                ) : (
                  'Confirmer le rendez-vous'
                )}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
