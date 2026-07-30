'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';

const ACCOUNT_APPOINTMENT_HREF = '/account/make-appointment';
const GUEST_APPOINTMENT_HREF = '/prendre-rendez-vous';

export default function ServiceAppointmentLink({ className }: { className?: string }) {
  const { status } = useSession();
  const href =
    status === 'authenticated' ? ACCOUNT_APPOINTMENT_HREF : GUEST_APPOINTMENT_HREF;

  return (
    <Link href={href} className={className}>
      Prendre rendez-vous
    </Link>
  );
}
