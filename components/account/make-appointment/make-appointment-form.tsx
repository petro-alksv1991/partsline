'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import moment from 'moment';
import { AppointmentStepper } from '@/components/account/make-appointment/appointment-stepper';
import { ServiceSelection } from '@/components/account/make-appointment/service-selection';
import {
  DateTimeSelection,
  isDateTimeStepComplete,
  toBookedSlots,
} from '@/components/account/make-appointment/date-time-selection';
import { CustomerInfoForm } from '@/components/account/make-appointment/customer-info-form';
import { ConfirmationStep } from '@/components/account/make-appointment/confirmation-step';
import { SelectedServicesNotice } from '@/components/account/make-appointment/selected-services-notice';
import { UpcomingAppointmentsNotice } from '@/components/account/make-appointment/upcoming-appointments-notice';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  createAppointment,
  getAppointmentById,
  getBookedSchedules,
  getUpcomingAppointments,
} from '@/actions/appointment.action';
import type {
  AppointmentUserInfo,
  BookedScheduleItem,
  PendingAppointmentItem,
  ServiceTypeItem,
} from '@/actions/appointment.action';
import type { CustomerInfoFormValues } from '@/validators/appointment.schema';
import { combineBusinessDateAndTime, toBusinessTime } from '@/utils/common/business-time.utils';
import { Status } from '@/utils/common/status-action.utils';
import { joinServiceTypeNames } from '@/utils/common/service-type.utils';

const PENDING_APPOINTMENT_STORAGE_KEY = 'partsline-pending-appointment-id';
const STATUS_POLL_INTERVAL_MS = 10_000;

type MakeAppointmentFormProps = {
  serviceTypes: ServiceTypeItem[];
  bookedSchedules: BookedScheduleItem[];
  userInfo: AppointmentUserInfo;
  initialPendingAppointment: PendingAppointmentItem | null;
  initialUpcomingAppointments: PendingAppointmentItem[];
};

function sortByStartDate(appointments: PendingAppointmentItem[]): PendingAppointmentItem[] {
  return [...appointments].sort(
    (first, second) =>
      new Date(first.startDate).getTime() - new Date(second.startDate).getTime(),
  );
}

function restoreFormFromAppointment(appointment: PendingAppointmentItem) {
  const startDate = toBusinessTime(appointment.startDate);

  return {
    selectedServiceIds: appointment.serviceTypeIds,
    selectedDate: startDate,
    selectedTime: moment(startDate).format('HH:mm'),
    customerInfo: {
      appointmentName: appointment.name,
      phone: appointment.phone,
      carNumber: appointment.carNumber,
      description: appointment.description,
    } satisfies CustomerInfoFormValues,
    isCustomerInfoValid: true,
  };
}

export function MakeAppointmentForm({
  serviceTypes,
  bookedSchedules: initialBookedSchedules,
  userInfo,
  initialPendingAppointment,
  initialUpcomingAppointments,
}: MakeAppointmentFormProps) {
  const initialFormState = initialPendingAppointment
    ? restoreFormFromAppointment(initialPendingAppointment)
    : null;

  const [step, setStep] = useState(initialPendingAppointment ? 4 : 1);
  const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>(
    initialFormState?.selectedServiceIds ?? [],
  );
  const [selectedDate, setSelectedDate] = useState<Date | null>(
    initialFormState?.selectedDate ?? null,
  );
  const [selectedTime, setSelectedTime] = useState<string | null>(
    initialFormState?.selectedTime ?? null,
  );
  const [customerInfo, setCustomerInfo] = useState<CustomerInfoFormValues>(
    initialFormState?.customerInfo ?? {
      appointmentName: userInfo.name,
      phone: userInfo.phone,
      carNumber: '',
      description: '',
    },
  );
  const [isCustomerInfoValid, setIsCustomerInfoValid] = useState(
    initialFormState?.isCustomerInfoValid ?? false,
  );
  const [pendingAppointment, setPendingAppointment] = useState<PendingAppointmentItem | null>(
    initialPendingAppointment,
  );
  const [upcomingAppointments, setUpcomingAppointments] = useState<PendingAppointmentItem[]>(
    initialUpcomingAppointments,
  );
  const [bookedSchedules, setBookedSchedules] =
    useState<BookedScheduleItem[]>(initialBookedSchedules);
  const [isPending, startTransition] = useTransition();

  const applyPendingAppointment = useCallback((appointment: PendingAppointmentItem) => {
    const restored = restoreFormFromAppointment(appointment);
    setPendingAppointment(appointment);
    setSelectedServiceIds(restored.selectedServiceIds);
    setSelectedDate(restored.selectedDate);
    setSelectedTime(restored.selectedTime);
    setCustomerInfo(restored.customerInfo);
    setIsCustomerInfoValid(restored.isCustomerInfoValid);
    setStep(4);
    localStorage.setItem(PENDING_APPOINTMENT_STORAGE_KEY, String(appointment.id));
  }, []);

  useEffect(() => {
    if (initialPendingAppointment) {
      localStorage.setItem(
        PENDING_APPOINTMENT_STORAGE_KEY,
        String(initialPendingAppointment.id),
      );
      return;
    }

    const storedId = localStorage.getItem(PENDING_APPOINTMENT_STORAGE_KEY);
    if (!storedId) {
      return;
    }

    const scheduleId = Number(storedId);
    if (Number.isNaN(scheduleId)) {
      localStorage.removeItem(PENDING_APPOINTMENT_STORAGE_KEY);
      return;
    }

    void getAppointmentById(scheduleId).then((appointment) => {
      if (appointment) {
        applyPendingAppointment(appointment);
        return;
      }

      localStorage.removeItem(PENDING_APPOINTMENT_STORAGE_KEY);
    });
  }, [applyPendingAppointment, initialPendingAppointment]);

  useEffect(() => {
    document.getElementById('page-scroll')?.scrollTo({ top: 0 });
  }, [step]);

  useEffect(() => {
    if (step !== 4 || !pendingAppointment || pendingAppointment.status !== null) {
      return;
    }

    const intervalId = window.setInterval(() => {
      void getAppointmentById(pendingAppointment.id).then((appointment) => {
        if (appointment?.status) {
          setPendingAppointment(appointment);
        }
      });
    }, STATUS_POLL_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [pendingAppointment, step]);

  useEffect(() => {
    if (!pendingAppointment) {
      return;
    }

    if (pendingAppointment.status === 'ACCEPTED') {
      setUpcomingAppointments((current) =>
        sortByStartDate([
          ...current.filter((appointment) => appointment.id !== pendingAppointment.id),
          pendingAppointment,
        ]),
      );
      return;
    }

    if (pendingAppointment.status === 'REJECTED') {
      setUpcomingAppointments((current) =>
        current.filter((appointment) => appointment.id !== pendingAppointment.id),
      );
    }
  }, [pendingAppointment]);

  const bookedSlots = useMemo(() => toBookedSlots(bookedSchedules), [bookedSchedules]);
  /** Le rendez-vous affiché dans le récapitulatif de l'étape 4 n'est pas répété dans la liste. */
  const visibleUpcomingAppointments = useMemo(
    () =>
      step === 4 && pendingAppointment
        ? upcomingAppointments.filter(
            (appointment) => appointment.id !== pendingAppointment.id,
          )
        : upcomingAppointments,
    [pendingAppointment, step, upcomingAppointments],
  );
  const selectedServices = serviceTypes.filter((service) =>
    selectedServiceIds.includes(service.id),
  );
  const selectedServiceNames = joinServiceTypeNames(selectedServices);
  const canProceedFromStep2 = isDateTimeStepComplete(selectedDate, selectedTime, bookedSlots);
  const canFinish =
    pendingAppointment?.status === 'ACCEPTED' || pendingAppointment?.status === 'REJECTED';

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

  const handleStep3Next = () => {
    if (
      selectedServiceIds.length === 0 ||
      selectedDate === null ||
      selectedTime === null ||
      !isCustomerInfoValid
    ) {
      return;
    }

    startTransition(async () => {
      const result = await createAppointment({
        serviceTypeIds: selectedServiceIds,
        startDate: combineBusinessDateAndTime(selectedDate, selectedTime).toISOString(),
        ...customerInfo,
      });

      if (result.status === Status.SUCCESS && 'data' in result && result.data) {
        const schedule = result.data as {
          id: number;
          status: PendingAppointmentItem['status'];
          source: PendingAppointmentItem['source'];
          startDate: Date;
          endDate: Date;
          carNumber: string;
          name: string;
          phone: string;
          serviceTypes?: { id: number; name: string }[];
        };

        applyPendingAppointment({
          id: schedule.id,
          status: schedule.status,
          source: schedule.source,
          startDate: schedule.startDate.toISOString(),
          endDate: schedule.endDate.toISOString(),
          carNumber: schedule.carNumber,
          name: schedule.name,
          phone: schedule.phone,
          description: customerInfo.description,
          serviceTypeIds: schedule.serviceTypes?.map((item) => item.id) ?? selectedServiceIds,
          serviceTypeName:
            joinServiceTypeNames(schedule.serviceTypes ?? []) ?? selectedServiceNames,
        });
        return;
      }

      toast.error(result.message);
    });
  };

  const handleFinish = () => {
    localStorage.removeItem(PENDING_APPOINTMENT_STORAGE_KEY);
    void getBookedSchedules().then(setBookedSchedules);
    void getUpcomingAppointments().then(setUpcomingAppointments);
    setPendingAppointment(null);
    setStep(1);
    setSelectedServiceIds([]);
    setSelectedDate(null);
    setSelectedTime(null);
    setCustomerInfo({
      appointmentName: userInfo.name,
      phone: userInfo.phone,
      carNumber: '',
      description: '',
    });
    setIsCustomerInfoValid(false);
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <UpcomingAppointmentsNotice appointments={visibleUpcomingAppointments} />

      <div className="flex flex-col items-center gap-1 px-2 text-center">
        <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">Prendre rendez-vous</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-gray-500 sm:text-base">
          Réservez un créneau pour l&apos;entretien ou la réparation de votre véhicule.
        </p>
      </div>

      <AppointmentStepper currentStep={step} />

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
              <SelectedServicesNotice names={selectedServiceNames} />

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
            <CustomerInfoForm
              defaultValues={customerInfo}
              onChange={handleCustomerInfoChange}
            />
          )}

          {step === 4 && pendingAppointment && (
            <ConfirmationStep appointment={pendingAppointment} />
          )}
        </div>

        <div
          className={cn(
            'flex w-full shrink-0 gap-2 sm:gap-3',
            step === 1 && 'flex-col sm:flex-row sm:justify-end',
            (step === 2 || step === 3) && 'flex-col-reverse sm:flex-row sm:justify-between',
            step === 4 && 'flex-col sm:flex-row sm:justify-end',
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
                onClick={handleStep3Next}
                className="h-11 w-full gap-2 bg-brand-red px-6 text-white hover:bg-brand-red/90 disabled:opacity-50 sm:h-10 sm:w-auto"
              >
                {isPending ? (
                  <>
                    <Spinner className="size-4" />
                    Enregistrement...
                  </>
                ) : (
                  <>
                    Suivant
                    <ChevronRight className="size-4" />
                  </>
                )}
              </Button>
            </>
          )}

          {step === 4 && canFinish && (
            <Button
              type="button"
              onClick={handleFinish}
              className="h-11 w-full bg-brand-red px-6 text-white hover:bg-brand-red/90 sm:h-10 sm:w-auto"
            >
              Terminer
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
