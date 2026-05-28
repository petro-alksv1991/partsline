"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import StripeCheckout from "@/components/payments/StripeCheckout.client";
import Brands from "@/components/common/Brands";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import Message from "@/components/common/message/Message";
import { MessageType } from "@/components/common/message/message-type.enum";
applyGoogleTranslateFix();

// ---- Utils ----
const toEUR = (n: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(n);

type CartItemRow = {
  id: string | number;
  title: string;
  slug?: string;
  description?: string | null;
  price: number;
  image?: string | null;
  qty: number;
  productQuantity: number;
};

const deliveryPrice = Number(process.env.NEXT_PUBLIC_DELIVERY_PRICE || 0);

const productHref = (it: CartItemRow) => {
  if (it?.slug) return `/product/${it.slug}`;
  const q = encodeURIComponent(it?.title || String(it?.id ?? ""));
  return `/search?q=${q}`;
};

// ---- Stepper ----
function Stepper({ step }: { step: 1 | 2 | 3 }) {
  const cls = (n: number) =>
    [
      "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs sm:text-sm whitespace-nowrap",
      step === n ? "bg-black text-white" : "bg-gray-100 text-gray-700",
    ].join(" ");
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <div className={cls(1)}>1 — Contenu du panier</div>
      <span className="text-gray-400 text-sm">→</span>
      <div className={cls(2)}>2 — Adresse et coordonnées</div>
      <span className="text-gray-400 text-sm">→</span>
      <div className={cls(3)}>3 — Paiement</div>
    </div>
  );
}

// ---- Totals ----
function Totals({
  items,
  footer,
}: {
  items: CartItemRow[];
  footer?: React.ReactNode;
}) {
  const net = useMemo(
    () => items.reduce((s, it) => s + Number(it.price) * (it.qty || 1), 0),
    [items],
  );
  const gross = +net.toFixed(2);
  const total = +(gross + deliveryPrice).toFixed(2);

  return (
    <div className="space-y-2 rounded-lg border p-4 text-sm sm:text-base">
      <div className="flex items-center justify-between gap-2">
        <span>Sous-total</span>
        <span className="shrink-0">{toEUR(net)}</span>
      </div>
      <div className="text-gray-500 text-xs sm:text-sm">TVA de 20% incluse</div>
      <div className="flex items-start justify-between gap-2">
        <span className="leading-snug">
          Frais de port{" "}
          <span className="text-gray-400 text-xs">(livraison en France)</span>
        </span>
        <span className="shrink-0">{toEUR(deliveryPrice)}</span>
      </div>
      <div className="flex items-center justify-between gap-2 border-t pt-2 font-semibold">
        <span>Total</span>
        <span className="shrink-0">{toEUR(total)}</span>
      </div>
      {footer}
    </div>
  );
}

function TrustBox() {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-amber-900 sm:text-base">
        Achats fiables
      </h3>
      <div className="mt-3 space-y-4 text-xs text-amber-900/90 sm:text-sm">
        <div className="flex gap-3">
          <svg
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:h-5 sm:w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M3 13h13V6H3v7Z" />
            <path d="M16 13h3l3 3v-6h-6v3Z" />
            <circle cx="7.5" cy="17.5" r="2" />
            <circle cx="18.5" cy="17.5" r="2" />
          </svg>
          <div>
            <p className="font-medium">Livraison rapide</p>
            <p className="mt-0.5">
              Nos entrepôts fonctionnent 24&nbsp;h sur 24, 7&nbsp;j sur 7 —
              expédition possible dans les 8&nbsp;h suivant la commande.
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          <svg
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:h-5 sm:w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M3 12a9 9 0 1 0 9-9" />
            <path d="M3 3v6h6" />
          </svg>
          <div>
            <p className="font-medium">Retours des articles</p>
            <p className="mt-0.5">
              Retour possible dans les 30&nbsp;jours sans justification.
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          <svg
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:h-5 sm:w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
          <div>
            <p className="font-medium">Sans défauts</p>
            <p className="mt-0.5">
              Les produits que nous vous livrons sont exempts de défauts.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

type Customer = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  country: string;
  city: string;
  street: string;
  house: string;
  zip: string;
};

type CreatedOrder = { id: number | string } | null;

export default function CartPage() {
  const cart = useCart() as any;
  const items: CartItemRow[] = (cart?.items ?? []) as CartItemRow[];

  const increment = (item: CartItemRow) => cart?.increment?.(String(item.id));
  const decrement = (item: CartItemRow) => cart?.decrement?.(String(item.id));
  const remove = (id: string | number) => cart?.remove?.(id);
  const clear = () => cart?.clear?.();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [order, setOrder] = useState<CreatedOrder>(null);
  const [error, setError] = useState<string | null>(null);

  const [customer, setCustomer] = useState<Customer>({
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    country: "",
    city: "",
    street: "",
    house: "",
    zip: "",
  });
  const [preview, setPreview] = useState<CartItemRow | null>(null);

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

  // ---------- Empty cart ----------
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

  // ---------- Step 1 ----------
  const Step1 = (
    <>
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold sm:text-2xl">Panier</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/" className="rounded-md border px-3 py-2 text-sm hover:bg-gray-100">
            Accueil
          </Link>
          <button
            type="button"
            onClick={clear}
            className="rounded-md border px-3 py-2 text-sm hover:bg-gray-100"
          >
            Vider le panier
          </button>
        </div>
      </div>

      <section className="grid gap-6 lg:grid-cols-3">
        {/* Items list */}
        <div className="lg:col-span-2">
          <div className="divide-y rounded-md border">
            {items.map((it: CartItemRow) => (
              <div className="p-3 sm:p-4" key={String(it.id)}>
             

                {/* ---- ROW 1 ---- */}
                <div className="flex items-start md:items-center gap-3">
                  {/* Thumbnail */}
                  <button
                    type="button"
                    onClick={() => setPreview(it)}
                    className="group shrink-0"
                    title={it.title}
                  >
                    <img
                      alt={it.title}
                      src={(it.image as string) || "/icon-192.png"}
                      width={80}
                      height={80}
                      className="h-16 w-16 rounded-md object-cover transition group-hover:opacity-80 sm:h-20 sm:w-20"
                    />
                  </button>

                  {/* Title + unit price */}
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setPreview(it)}
                      className="group w-full text-left"
                      title={it.title}
                    >
                      <p className="line-clamp-2 font-medium leading-snug group-hover:underline md:truncate">
                        {it.title}
                      </p>
                    </button>
                    <p className="mt-1 text-sm text-gray-500">
                      {toEUR(Number(it.price))} / pièce
                    </p>

                    {/* ---- ROW 2 (mobile/tablet only, indented) ---- */}
                    <div className="mt-2 flex items-center justify-between md:hidden">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => decrement(it)}
                          className="flex h-8 w-8 items-center justify-center rounded-md border text-base"
                          aria-label="Diminuer la quantité"
                        >
                          −
                        </button>
                        <span className="w-8 select-none text-center text-sm font-medium">
                          {it.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => increment(it)}
                          className="flex h-8 w-8 items-center justify-center rounded-md border text-base"
                          aria-label="Augmenter la quantité"
                        >
                          +
                        </button>
                      </div>
                      <span className="font-semibold">
                        {toEUR(Number(it.price) * Number(it.qty))}
                      </span>
                    </div>
                  </div>

                  {/* Remove — mobile/tablet */}
                  <button
                    type="button"
                    onClick={() => remove(String(it.id))}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-gray-500 hover:bg-gray-100 md:hidden"
                    aria-label="Supprimer l'article"
                    title="Supprimer l'article"
                  >
                    ×
                  </button>

                  {/* Desktop-only controls (stepper + price + remove) */}
                  <div className="hidden shrink-0 items-center gap-3 md:flex">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => decrement(it)}
                        className="flex h-8 w-8 items-center justify-center rounded-md border"
                        aria-label="Diminuer la quantité"
                      >
                        −
                      </button>
                      <span className="w-8 select-none text-center text-sm font-medium">
                        {it.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => increment(it)}
                        className="flex h-8 w-8 items-center justify-center rounded-md border"
                        aria-label="Augmenter la quantité"
                      >
                        +
                      </button>
                    </div>
                    <span className="w-24 text-right font-semibold">
                      {toEUR(Number(it.price) * Number(it.qty))}
                    </span>
                    <button
                      type="button"
                      onClick={() => remove(String(it.id))}
                      className="flex h-8 w-8 items-center justify-center rounded-md border text-gray-500 hover:bg-gray-100"
                      aria-label="Supprimer l'article"
                      title="Supprimer l'article"
                    >
                      ×
                    </button>
                  </div>
                </div>

                {it.qty > it.productQuantity && (
                  <p className="mt-2 text-xs text-red-700">
                    Livraison sous 5 à 10 jours.
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Sidebar */}
        <aside className="h-max space-y-4 lg:sticky lg:top-6">
          <Totals
            items={items}
            footer={
              <button
                type="button"
                onClick={() => setStep(2)}
                className="mt-3 w-full rounded-md bg-black px-4 py-2.5 text-sm font-medium text-white hover:bg-gray-900 sm:text-base"
              >
                Commander
              </button>
            }
          />
          <TrustBox />
        </aside>
      </section>

      {/* Product preview modal */}
      {preview && (
        <div className="fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setPreview(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-product-title"
            className="absolute left-1/2 top-1/2 max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-white shadow-xl"
          >
            <button
              type="button"
              aria-label="Fermer"
              className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border hover:bg-gray-100"
              onClick={() => setPreview(null)}
              title="Fermer"
            >
              ×
            </button>
            <div className="grid sm:grid-cols-2">
              <div className="border-b p-5 sm:border-b-0 sm:border-r">
                <img
                  alt={preview.title}
                  src={(preview.image as string) || "/icon-192.png"}
                  width={800}
                  height={600}
                  className="mx-auto h-52 w-full object-contain sm:h-64"
                />
              </div>
              <div className="p-5">
                <h3
                  id="cart-product-title"
                  className="pr-8 text-base font-semibold leading-snug sm:text-lg"
                >
                  {preview.title}
                </h3>
                <p className="mt-2 text-sm text-gray-600">
                  {preview.description || "Description non disponible."}
                </p>
                <div className="mt-4 text-xl font-semibold">
                  {toEUR(Number(preview.price))}
                </div>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href={productHref(preview)}
                    className="rounded-md border px-3 py-2 text-sm hover:bg-gray-50"
                    title="Voir la fiche du produit"
                  >
                    Voir la fiche
                  </Link>
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="rounded-md bg-black px-4 py-2 text-sm text-white"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <Brands />
    </>
  );

  // ---------- Step 2 ----------
  async function submitOrder() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
            country: customer.country,
            city: customer.city,
            street: customer.street,
            house: Number(customer.house),
            zip: customer.zip,
          },
        }),
      });

      if (!res.ok) {
        const t = await res.text().catch(() => "");
        throw new Error(t || "Erreur lors de la création de la commande");
      }

      const data = (await res.json()) as CreatedOrder;
      setOrder(data);
      setStep(3);
    } catch (e: any) {
      const message = JSON.parse(e?.message);
      setError(message?.error || "Impossible de créer la commande");
    } finally {
      setSubmitting(false);
    }
  }

  const Step2 = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submitOrder();
      }}
      autoComplete="off"
      className="mx-auto max-w-xl space-y-4 rounded-md border bg-white p-4 sm:p-6"
    >
      {error && <Message message={error} severity={MessageType.ERROR} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm text-gray-600">Prénоm*</label>
          <input
            required
            autoComplete="off"
            className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
            value={customer.firstName}
            onChange={(e) =>
              setCustomer((s) => ({ ...s, firstName: e.target.value }))
            }
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-gray-600">Nоm*</label>
          <input
            required
            autoComplete="off"
            className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
            value={customer.lastName}
            onChange={(e) =>
              setCustomer((s) => ({ ...s, lastName: e.target.value }))
            }
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm text-gray-600">
          Contact (tél.)*
          </label>
          <input
            inputMode="tel"
            autoComplete="off"
            required
            className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
            value={customer.phone}
            onChange={(e) =>
              setCustomer((s) => ({ ...s, phone: e.target.value }))
            }
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-gray-600">Е-mail</label>
          <input
            inputMode="email"
            className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
            value={customer.email}
            autoComplete="off"
            onChange={(e) =>
              setCustomer((s) => ({ ...s, email: e.target.value }))
            }
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="checkout-country" className="mb-1 block text-sm text-gray-600">Pays</label>
          <input
            id="checkout-country"
            name="customer_country"
            required
            className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
            value={customer.country}
            autoComplete="new-password"
            onChange={(e) =>
              setCustomer((s) => ({ ...s, country: e.target.value }))
            }
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-gray-600">Ville</label>
          <input
            required
            className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
            value={customer.city}
            autoComplete="new-password"
            onChange={(e) =>
              setCustomer((s) => ({ ...s, city: e.target.value }))
            }
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm text-gray-600">Rue</label>
          <input
            required
            className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
            value={customer.street}
            autoComplete="new-password"
            onChange={(e) =>
              setCustomer((s) => ({ ...s, street: e.target.value }))
            }
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-gray-600">
            Numéro de maison
          </label>
          <input
            inputMode="numeric"
            required
            className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
            value={customer.house}
            autoComplete="new-password"
            onChange={(e) =>
              setCustomer((s) => ({ ...s, house: e.target.value }))
            }
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-sm text-gray-600">Code postal</label>
        <input
          inputMode="numeric"
          required
          className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
          value={customer.zip}
          autoComplete="new-password"
          onChange={(e) => setCustomer((s) => ({ ...s, zip: e.target.value }))}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setStep(1)}
          className="rounded-md border px-4 py-2 text-sm hover:bg-gray-50"
        >
          Retour au panier
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex min-w-[150px] justify-center rounded-md bg-black px-4 py-2 text-sm text-white disabled:opacity-50 sm:min-w-[180px] sm:text-base"
        >
          {!submitting && "Valider la commande"}
          {submitting && (
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
          )}
        </button>
      </div>
    </form>
  );

  // ---------- Step 3 ----------
  const Step3 = (
    <div className="mx-auto max-w-xl space-y-4 rounded-md border bg-white p-4 sm:p-6">
      <h2 className="text-lg font-semibold">Commande créée</h2>
      <p className="text-sm text-gray-700">
        Numéro de commande :{" "}
        <strong>#{(order as any)?.id ?? "—"}</strong>
      </p>
      {order?.id && <StripeCheckout orderId={+order.id} />}
    </div>
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <Stepper step={step} />
      {step === 1 && Step1}
      {step === 2 && Step2}
      {step === 3 && Step3}
    </main>
  );
}
