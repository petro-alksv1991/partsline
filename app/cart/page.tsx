"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import StripeCheckout from "@/components/payments/StripeCheckout.client";
import Brands from "@/components/Brands";
import { applyGoogleTranslateFix } from "@/utils/apply-google-translate";
import Message from "@/components/message/Message";
import { MessageType } from "@/components/message/message-type.enum";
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

// Build product link (prefer slug, fallback to search by title/id)
const productHref = (it: CartItemRow) => {
  if (it?.slug) return `/product/${it.slug}`;
  const q = encodeURIComponent(it?.title || String(it?.id ?? ""));
  return `/search?q=${q}`;
};

// ---- Stepper (UI only) ----
function Stepper({ step }: { step: 1 | 2 | 3 }) {
  const cls = (n: number) =>
    [
      "flex items-center gap-2 rounded-full px-3 py-1.5 text-sm",
      step === n ? "bg-black text-white" : "bg-gray-100 text-gray-700",
    ].join(" ");
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
      <div className={cls(1)}>1 — Contenu du panier</div>
      <span className="text-gray-400">→</span>
      <div className={cls(2)}>2 — Adresse et coordonnées</div>
      <span className="text-gray-400">→</span>
      <div className={cls(3)}>3 — Paiement</div>
    </div>
  );
}

// ---- Totals box reused on steps ----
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
    <div className="mt-6 space-y-2 rounded-lg border p-4">
      <div className="flex justify-between">
        <span>Sous-total</span>
        <span>{toEUR(net)}</span>
      </div>
      <div className="flex justify-between">
        <span>TVA de (20%) incluse</span>
      </div>
      <div className="flex justify-between">
        <span>
          Frais de port{" "}
          <span className="text-gray-500">(en cas de livraison en France)</span>
        </span>
        <span>{toEUR(deliveryPrice)}</span>
      </div>
      <div className="flex justify-between font-semibold">
        <span>Total</span>
        <span>{toEUR(total)}</span>
      </div>
      {footer}
    </div>
  );
}

function TrustBox() {
  return (
    <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
      <h3 className="text-base font-semibold text-amber-900">Achats fiables</h3>

      <div className="mt-3 space-y-4 text-sm text-amber-900/90">
        {/* Livraison rapide */}
        <div className="flex gap-3">
          <svg
            className="h-5 w-5 mt-0.5 text-amber-700"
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
            <p className="mt-1">
              Nos entrepôts fonctionnent 24&nbsp;heures sur 24 et 7&nbsp;jours
              sur 7, c'est pourquoi nous sommes en mesure d'envoyer les
              marchandises même dans les 8&nbsp;h à compter de la commande
              passée.
            </p>
          </div>
        </div>

        {/* Retours des articles */}
        <div className="flex gap-3">
          <svg
            className="h-5 w-5 mt-0.5 text-amber-700"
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
            <p className="mt-1">
              Dans notre boutique en ligne, vous pouvez nous retourner la
              marchandise achetée dans un délai de 30&nbsp;jours sans avoir à en
              donner la raison.
            </p>
          </div>
        </div>

        {/* Sans défauts */}
        <div className="flex gap-3">
          <svg
            className="h-5 w-5 mt-0.5 text-amber-700"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
          <div>
            <p className="font-medium">Sans défauts</p>
            <p className="mt-1">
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

  const increment = (item: CartItemRow) => {
    const id = String(item.id);
    cart?.increment?.(id);
  };
  const decrement = (item: CartItemRow) => {
    const id = String(item.id);
    cart?.decrement?.(id);
  };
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

  // Prefill step-2 fields from account (if logged in)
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
      } catch (_) {
        // silent fail — prefill is optional
      }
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
      <main className="max-w-6xl mx-auto px-4 py-10">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Panier</h1>
          <Link
            href="/"
            className="border rounded-md px-3 py-2 hover:bg-gray-100"
          >
            Accueil
          </Link>
        </div>
        <p className="text-gray-600">Le panier est vide.</p>
      </main>
    );
  }

  // ---------- Step 1: cart review ----------
  const Step1 = (
    <>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Panier</h1>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="border rounded-md px-3 py-2 hover:bg-gray-100"
          >
            Accueil
          </Link>
          <button
            type="button"
            onClick={clear}
            className="border rounded-md px-3 py-2 hover:bg-gray-100"
          >
            Vider le panier
          </button>
        </div>
      </div>

      <section className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="divide-y rounded-md border">
            {items.map((it: CartItemRow) => (
              <div className="p-4" key={String(it.id)}>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setPreview(it)}
                    className="group flex items-center gap-4 flex-1 min-w-0 text-left"
                    title={it.title}
                  >
                    <div className="shrink-0">
                      <img
                        alt={it.title}
                        src={(it.image as string) || "/icon-192.png"}
                        width={80}
                        height={80}
                        className="rounded-md object-cover transition group-hover:opacity-90"
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate group-hover:underline">
                        {it.title}
                      </div>
                      <div className="text-sm text-gray-500">
                        {toEUR(Number(it.price))} / pièce
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => decrement(it)}
                      className="h-8 w-8 border rounded-md"
                      aria-label="Diminuer la quantité"
                    >
                      −
                    </button>
                    <span className="w-8 text-center select-none">
                      {it.qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => increment(it)}
                      className="h-8 w-8 border rounded-md"
                      aria-label="Augmenter la quantité"
                    >
                      +
                    </button>
                  </div>

                  <div className="w-28 text-right font-medium">
                    {toEUR(Number(it.price) * Number(it.qty))}
                  </div>

                  <button
                    type="button"
                    onClick={() => remove(String(it.id))}
                    className="ml-2 h-8 w-8 border rounded-md"
                    aria-label="Supprimer l’article"
                    title="Supprimer l’article"
                  >
                    ×
                  </button>
                </div>
                {it.qty > it.productQuantity && (
                  <div className="pl-4 inline-flex items-center gap-2 pt-3 text-red-800 text-xs">
                    Livraison sous 5 à 10 jours.
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <aside className="lg:col-span-1 lg:sticky lg:top-6 h-max space-y-4">
          <Totals
            items={items}
            footer={
              <button
                type="button"
                onClick={() => setStep(2)}
                className="mt-3 w-full rounded-md bg-black px-4 py-2.5 text-white"
              >
                Commander
              </button>
            }
          />
          <TrustBox />
        </aside>
      </section>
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
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(900px,calc(100%-2rem))] rounded-xl bg-white shadow-xl overflow-hidden"
          >
            <button
              type="button"
              aria-label="Fermer"
              className="absolute right-3 top-3 h-8 w-8 rounded-full border hover:bg-gray-50"
              onClick={() => setPreview(null)}
              title="Fermer"
            >
              ×
            </button>

            <div className="grid md:grid-cols-2">
              <div className="p-5 border-b md:border-b-0 md:border-r">
                <img
                  alt={preview.title}
                  src={(preview.image as string) || "/icon-192.png"}
                  width={800}
                  height={600}
                  className="mx-auto h-64 w-full max-w-full object-contain"
                />
              </div>
              <div className="p-5">
                <h3 id="cart-product-title" className="text-lg font-semibold">
                  {preview.title}
                </h3>
                <p className="mt-2 text-sm text-gray-700">
                  {preview.description || "Description non disponible."}
                </p>
                <div className="mt-4 text-xl font-semibold">
                  {preview.price.toString()}
                </div>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href={productHref(preview)}
                    className="rounded-md border px-3 py-2 hover:bg-gray-50"
                    title="Voir la fiche du produit"
                  >
                    Voir la fiche
                  </Link>
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="rounded-md bg-black px-4 py-2 text-white"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Brands info at the bottom of the cart (logos) */}
      <Brands />
    </>
  );

  // ---------- Step 2: details ----------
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
      className="mx-auto max-w-xl space-y-4 rounded-md border bg-white p-4"
    >
      {error && (
        <Message message={error} severity={MessageType.ERROR} />
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm text-gray-600">Prénom</label>
          <input
            required
            className="w-full rounded-md border px-3 py-2"
            value={customer.firstName}
            onChange={(e) =>
              setCustomer((s) => ({ ...s, firstName: e.target.value }))
            }
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-gray-600">Nom</label>
          <input
            required
            className="w-full rounded-md border px-3 py-2"
            value={customer.lastName}
            onChange={(e) =>
              setCustomer((s) => ({ ...s, lastName: e.target.value }))
            }
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm text-gray-600">
            Téléphone mobile
          </label>
          <input
            inputMode="tel"
            required
            className="w-full rounded-md border px-3 py-2"
            value={customer.phone}
            onChange={(e) =>
              setCustomer((s) => ({ ...s, phone: e.target.value }))
            }
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-gray-600">E-mail</label>
          <input
            inputMode="email"
            className="w-full rounded-md border px-3 py-2"
            value={customer.email}
            onChange={(e) =>
              setCustomer((s) => ({ ...s, email: e.target.value }))
            }
          />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm text-gray-600">Pays</label>
          <input
            inputMode="text"
            required
            className="w-full rounded-md border px-3 py-2"
            value={customer.country}
            onChange={(e) =>
              setCustomer((s) => ({ ...s, country: e.target.value }))
            }
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-gray-600">Ville</label>
          <input
            inputMode="text"
            required
            className="w-full rounded-md border px-3 py-2"
            value={customer.city}
            onChange={(e) =>
              setCustomer((s) => ({ ...s, city: e.target.value }))
            }
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm text-gray-600">Rue</label>
          <input
            inputMode="text"
            required
            className="w-full rounded-md border px-3 py-2"
            value={customer.street}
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
            className="w-full rounded-md border px-3 py-2"
            value={customer.house}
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
          className="w-full rounded-md border px-3 py-2"
          value={customer.zip}
          required
          onChange={(e) => setCustomer((s) => ({ ...s, zip: e.target.value }))}
        />
      </div>
      <div className="flex items-center justify-between  gap-3">
        <button
          type="button"
          onClick={() => setStep(1)}
          className="rounded-md border px-4 py-2 hover:bg-gray-50"
        >
          Retour au panier
        </button>

        <button
          type="submit"
          disabled={submitting}
          className="flex justify-center rounded-md bg-black px-4 py-2 text-white disabled:opacity-50 min-w-[180px]"
        >
          {!submitting && "Valider la commande"}
          {submitting && (
            <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
          )}
        </button>
      </div>
    </form>
  );

  // ---------- Step 3: payment placeholder ----------
  const Step3 = (
    <div className="mx-auto max-w-xl space-y-4 rounded-md border bg-white p-4">
      <h2 className="text-lg font-semibold">
        <span>Commande créée</span>
      </h2>
      <p className="text-sm text-gray-700">
        <span>
          Numéro de commande : <strong>#{(order as any)?.id ?? "—"}</strong>
        </span>
      </p>

      {order?.id && <StripeCheckout orderId={+order.id} />}
    </div>
  );

  return (
    <main className="max-w-6xl mx-auto px-4 py-10">
      <Stepper step={step} />
      {step === 1 && Step1}
      {step === 2 && Step2}
      {step === 3 && Step3}
    </main>
  );
}
