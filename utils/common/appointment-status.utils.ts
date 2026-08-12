import type { ScheduleSource, ScheduleStatus } from '@prisma/client';

/**
 * A schedule with `source === 'ADMIN'` was entered by the staff in the admin
 * calendar: it is firm as soon as it is created. Only requests booked online
 * (`source === 'CLIENT'`) need a decision, which is why their status is still
 * empty. Both cases share `status === null`, so never read the status alone.
 */
export type AppointmentDecisionFields = {
  status: ScheduleStatus | null;
  source: ScheduleSource;
};

export function isStaffCreatedAppointment(appointment: AppointmentDecisionFields): boolean {
  return appointment.source === 'ADMIN';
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
