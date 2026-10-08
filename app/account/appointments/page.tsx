import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { getAppointmentHistory } from '@/actions/appointment.action';
import { AppointmentHistory } from '@/components/account/appointment-history';
import { AppointmentModeSwitch } from '@/components/account/appointment-mode-switch';
import { authOptions } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AppointmentHistoryPage() {
  const session = await getServerSession(authOptions);

  if (!(session?.user as { id?: string })?.id) {
    redirect('/login?returnTo=/account/appointments');
  }

  const appointments = await getAppointmentHistory();

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <AppointmentModeSwitch />
      <AppointmentHistory appointments={appointments} />
    </div>
  );
}
