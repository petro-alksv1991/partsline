"use client";

import React from "react";
import { CartProvider } from "../context/CartContext";
import { SessionProvider } from "next-auth/react";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";

applyGoogleTranslateFix();

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <CartProvider>{children}</CartProvider>
    </SessionProvider>
  )
}
