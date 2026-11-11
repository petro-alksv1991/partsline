'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';

export const APPOINTMENT_NOTIFICATION_SEEN_HREF = '/account/make-appointment';

const ENDPOINT = '/api/account/appointment-notifications';

const AppointmentNotificationCtx = createContext<boolean>(false);

/**
 * Passe par un route handler et non par une Server Action : une action lancée depuis le layout
 * racine pendant un redirect (ex. /account → /account/garage) perturbe le routeur de Next.
 */
export const AppointmentNotificationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { status } = useSession();
  const pathname = usePathname();
  const [hasUnseen, setHasUnseen] = useState(false);
  const authenticated = status === 'authenticated';
  const onSeenPage = pathname === APPOINTMENT_NOTIFICATION_SEEN_HREF;

  useEffect(() => {
    if (!authenticated) {
      return;
    }

    if (onSeenPage) {
      fetch(ENDPOINT, { method: 'POST', cache: 'no-store' })
        .then((res) => {
          if (res.ok) setHasUnseen(false);
        })
        .catch(() => {});
      return;
    }

    const controller = new AbortController();
    fetch(ENDPOINT, { cache: 'no-store', signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { hasUnseen?: boolean } | null) => {
        setHasUnseen(Boolean(data?.hasUnseen));
      })
      .catch(() => {});

    return () => controller.abort();
  }, [authenticated, pathname, onSeenPage]);

  return (
    <AppointmentNotificationCtx.Provider value={authenticated && hasUnseen && !onSeenPage}>
      {children}
    </AppointmentNotificationCtx.Provider>
  );
};

export function useHasAppointmentNotification(): boolean {
  return useContext(AppointmentNotificationCtx);
}
