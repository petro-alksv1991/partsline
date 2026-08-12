import type { ScheduleStatus } from '@prisma/client';

/**
 * A schedule without a serviceTypeId was entered by the staff in the admin
 * calendar: it is firm as soon as it is created. Only requests booked online
 * carry a service type and need a decision, which is why their status is still
 * empty. Both cases share `status === null`, so never read the status alone.
 */
export type AppointmentDecisionFields = {
  status: ScheduleStatus | null;
  serviceTypeId: number | null;
};

export function isStaffCreatedAppointment(appointment: AppointmentDecisionFields): boolean {
  return appointment.serviceTypeId === null;
}

export function isAwaitingConfirmation(appointment: AppointmentDecisionFields): boolean {
  return appointment.status === null && !isStaffCreatedAppointment(appointment);
}

export function isConfirmedAppointment(appointment: AppointmentDecisionFields): boolean {
  return (
    appointment.status === 'ACCEPTED' ||
    (appointment.status === null && isStaffCreatedAppointment(appointment))
  );
}
