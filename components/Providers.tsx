'use client';

import { SessionProvider } from 'next-auth/react';
import { CartProvider } from '@/context/CartContext';
import { ReactNode } from 'react';
import { applyGoogleTranslateFix } from '@/utils/common/apply-google-translate';
applyGoogleTranslateFix();

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <CartProvider>{children}</CartProvider>
    </SessionProvider>
  );
}