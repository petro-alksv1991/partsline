"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { Stepper } from "@/components/cart/Stepper";
import { CartStep1 } from "@/components/cart/CartStep1";
import { CartStep2 } from "@/components/cart/CartStep2";
import { CheckoutForm } from "@/components/cart/CheckoutForm";
import { CartStep3 } from "@/components/cart/CartStep3";
import type { CartItemRow, Customer, CreatedOrder } from "@/types/cart.type";
import { DeliveryType, emptyCustomerAddress, isPickupDelivery } from "@/utils/cart/delivery.utils";

applyGoogleTranslateFix();

export default function CartPage() {
  const cart = useCart() as any;
  const items: CartItemRow[] = (cart?.items ?? []) as CartItemRow[];

  const increment = (item: CartItemRow) => cart?.increment?.(String(item.id));
  const decrement = (item: CartItemRow) => cart?.decrement?.(String(item.id));
  const remove = (id: string | number) => cart?.remove?.(id);
  const clear = () => cart?.clear?.();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [submitting, setSubmitting] = useState(false);
  const [order, setOrder] = useState<CreatedOrder>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<CartItemRow | null>(null);

  const [deliveryType, setDeliveryType] = useState<DeliveryType>(DeliveryType.HOME);
  const deliveryTypeRef = useRef(deliveryType);
  deliveryTypeRef.current = deliveryType;

  const [customer, setCustomer] = useState<Customer>({
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    ...emptyCustomerAddress(),
  });

  function handleDeliveryTypeChange(type: DeliveryType) {
    setDeliveryType(type);
    if (isPickupDelivery(type)) {
      setCustomer((s) => ({ ...s, ...emptyCustomerAddress() }));
    }
  }

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/checkout/prefill", { cache: "no-store" });
        if (!res.ok) return;
        const dataJson = await res.json().catch(() => null);
        const data = dataJson?.data;
        if (!data) return;
        setCustomer((s) => ({
          firstName: s.firstName || data?.firstName || "",
          lastName: s.lastName || data?.lastName || "",
          phone: s.phone || data?.phone || "",
          email: s.email || data?.email || "",
          country: s.country || data?.country || "",
          city: s.city || data?.city || "",
          street: s.street || data?.street || "",
          house: s.house || data?.house || "",
          zip: s.zip || data?.zip || "",
        }));
      } catch (_) {}
    })();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreview(null);
    };
    if (preview) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);

  async function submitOrder() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveryType,
          items: items.map((it) => ({
            productId: it?.id ?? null,
            title: it?.title,
            price: Number(it?.price ?? 0),
            qty: Number(it?.qty ?? 1),
            image: it?.image ?? null,
          })),
          customer: {
            name:
              `${customer.firstName.trim()} ${customer.lastName.trim()}`.trim() ||
              "Client",
            phone: customer.phone,
            email: customer.email || "",
            ...(isPickupDelivery(deliveryType)
              ? {}
              : {
                  country: customer.country,
                  city: customer.city,
                  street: customer.street,
                  house: Number(customer.house),
                  zip: customer.zip,
                }),
          },
        }),
      });

      if (!res.ok) {
        const t = await res.text().catch(() => "");
        throw new Error(t || "Erreur lors de la création de la commande");
      }

      const data = (await res.json()) as CreatedOrder;
      setOrder(data);
      setStep(4);
    } catch (e: any) {
      const message = JSON.parse(e?.message);
      setError(message?.error || "Impossible de créer la commande");
    } finally {
      setSubmitting(false);
    }
  }

  if (!items || items.length === 0) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-bold">Panier</h1>
          <Link href="/" className="rounded-md border px-3 py-2 text-sm hover:bg-gray-100">
            Accueil
          </Link>
        </div>
        <p className="text-gray-600">Le panier est vide.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <Stepper step={step} />
      {step === 1 && (
        <CartStep1
          items={items}
          preview={preview}
          setPreview={setPreview}
          increment={increment}
          decrement={decrement}
          remove={remove}
          clear={clear}
          onNext={() => setStep(2)}
        />
      )}
      {step === 2 && (
        <CartStep2
          deliveryType={deliveryType}
          setDeliveryType={handleDeliveryTypeChange}
          onBack={() => setStep(1)}
          onNext={() => setStep(3)}
        />
      )}
      {step === 3 && (
        <CheckoutForm
          customer={customer}
          setCustomer={setCustomer}
          deliveryType={deliveryType}
          submitting={submitting}
          error={error}
          onSubmit={submitOrder}
          onBack={() => setStep(2)}
        />
      )}
      {step === 4 && <CartStep3 order={order} />}
    </main>
  );
}
