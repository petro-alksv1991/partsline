import {
  getAppointmentUserInfo,
  getBookedSchedules,
  getPendingAppointment,
  getServiceTypes,
  getUpcomingAppointments,
} from '@/actions/appointment.action';
import Image from 'next/image';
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
      <div className="flex flex-col items-center gap-3 text-center sm:gap-4">
        <Image
          src="/images/garage/AUTO_CLUB_FR_logo.png"
          alt="Auto Club FR"
          width={360}
          height={108}
          className="h-16 w-auto max-w-[min(100%,280px)] object-contain sm:h-28 sm:max-w-[min(100%,360px)]"
        />
        <div className="flex flex-col gap-1 sm:gap-2">
          <h2 className="text-lg font-bold text-gray-900 sm:text-xl">Prendre rendez-vous</h2>
          <p className="px-1 text-sm leading-relaxed text-gray-700">
            Réservez un créneau pour l&apos;entretien ou la réparation de votre véhicule
          </p>
        </div>
      </div>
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
