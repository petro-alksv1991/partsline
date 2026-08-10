import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { getAppointmentHistory } from '@/actions/appointment.action';
import { AppointmentHistory } from '@/components/account/appointment-history';
import { authOptions } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AppointmentHistoryPage() {
  const session = await getServerSession(authOptions);

  if (!(session?.user as { id?: string })?.id) {
    redirect('/login?returnTo=/account/appointments');
  }

  const appointments = await getAppointmentHistory();

  return <AppointmentHistory appointments={appointments} />;
}
