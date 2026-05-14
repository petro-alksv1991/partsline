"use client";

import { useEffect, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";

applyGoogleTranslateFix();

const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!,
);

function Inner() {
  const stripe = useStripe();
  const elements = useElements();
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;

    setLoading(true);
    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: `${window.location.origin}/payment-status` },
    });
    setLoading(false);

    if (error) setMsg(error.message || "Paiement non effectué");
    else {
      setMsg("Paiement initié, vérification du statut…");
    }
  }

  return (
    <form onSubmit={pay} className="space-y-4">
      <PaymentElement />
      {msg && <div className="text-sm text-gray-600">{msg}</div>}
      <div className="flex items-center justify-end gap-3">
        <button
          type="submit"
          disabled={loading}
          className="flex justify-center rounded-md bg-black px-4 py-2 text-white disabled:opacity-50 min-w-[180px]"
        >
          {!loading && <span>"Payer"</span>}
          {loading && (
            <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
          )}
        </button>
      </div>
    </form>
  );
}

export default function StripeCheckout({ orderId }: { orderId: number }) {
  const [clientSecret, setClientSecret] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/payments/stripe/intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const json = await res.json();
      setClientSecret(json.clientSecret ?? null);
    })();
  }, [orderId]);

  if (!clientSecret)
    return (
      <div>
        <span>Chargement du paiement…</span>
      </div>
    );

  return (
    <Elements
      stripe={stripePromise}
      options={{ clientSecret, appearance: { theme: "stripe" } }}
    >
      <Inner />
    </Elements>
  );
}
