"use client";

import { useEffect, useRef, useState } from "react";

export default function CartToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      const ev = e as CustomEvent<{ title?: string }>;
      const title = ev?.detail?.title;
      setMsg(`Товар додано${title ? `: ${title}` : ""}`);

      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => setMsg(null), 2200);
    };

    window.addEventListener("cart:add", handler as EventListener);
    return () => {
      window.removeEventListener("cart:add", handler as EventListener);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!msg) return null;

  return (
    <div
      role="status"
      style={{
        position: "fixed",
        right: "16px",
        bottom: "16px",
        zIndex: 9999,
        padding: "12px 14px",
        background: "rgba(0,0,0,0.8)",
        color: "#fff",
        borderRadius: 8,
        boxShadow: "0 6px 24px rgba(0,0,0,0.25)",
        fontSize: 14,
        lineHeight: 1.2,
        maxWidth: 360,
      }}
    >
      {msg}
    </div>
  );
}