import {
  getAppointmentUserInfo,
  getBookedSchedules,
  getPendingAppointment,
  getServiceTypes,
  getUpcomingAppointments,
} from '@/actions/appointment.action';
import { AppointmentModeSwitch } from '@/components/account/appointment-mode-switch';
import { MakeAppointmentForm } from '@/components/account/make-appointment/make-appointment-form';

export const dynamic = 'force-dynamic';

export default async function MakeAppointmentPage() {
  const [serviceTypes, bookedSchedules, userInfo, pendingAppointment, upcomingAppointments] =
    await Promise.all([
      getServiceTypes(),
      getBookedSchedules(),
      getAppointmentUserInfo(),
      getPendingAppointment(),
      getUpcomingAppointments(),
    ]);

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <AppointmentModeSwitch />
      <MakeAppointmentForm
        serviceTypes={serviceTypes}
        bookedSchedules={bookedSchedules}
        userInfo={userInfo}
        initialPendingAppointment={pendingAppointment}
        initialUpcomingAppointments={upcomingAppointments}
      />
    </div>
  );
}
