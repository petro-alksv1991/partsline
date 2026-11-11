'use client';

import { SessionProvider } from 'next-auth/react';
import { CartProvider } from '@/context/CartContext';
import { VehicleProvider } from '@/context/VehicleContext';
import { AppointmentNotificationProvider } from '@/context/AppointmentNotificationContext';
import { ReactNode } from 'react';
import { applyGoogleTranslateFix } from '@/utils/common/apply-google-translate';
applyGoogleTranslateFix();

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <AppointmentNotificationProvider>
        <VehicleProvider>
          <CartProvider>{children}</CartProvider>
        </VehicleProvider>
      </AppointmentNotificationProvider>
    </SessionProvider>
  );
}