'use client';

import { SessionProvider } from 'next-auth/react';
import { CartProvider } from '@/context/CartContext';
import { VehicleProvider } from '@/context/VehicleContext';
import { ReactNode } from 'react';
import { applyGoogleTranslateFix } from '@/utils/common/apply-google-translate';
applyGoogleTranslateFix();

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <VehicleProvider>
        <CartProvider>{children}</CartProvider>
      </VehicleProvider>
    </SessionProvider>
  );
}