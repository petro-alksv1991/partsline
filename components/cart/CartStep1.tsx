import Link from "next/link";
import Brands from "@/components/common/Brands";
import { Totals } from "./Totals";
import { TrustBox } from "./TrustBox";
import { toEUR, productHref } from "@/utils/cart/cart.utils";
import type { CartItemRow } from "@/types/cart.type";

type Props = {
  items: CartItemRow[];
  preview: CartItemRow | null;
  setPreview: (item: CartItemRow | null) => void;
  increment: (item: CartItemRow) => void;
  decrement: (item: CartItemRow) => void;
  remove: (id: string | number) => void;
  clear: () => void;
  onNext: () => void;
};

export function CartStep1({
  items,
  preview,
  setPreview,
  increment,
  decrement,
  remove,
  clear,
  onNext,
}: Props) {
  return (
    <>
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
        <div className="lg:col-span-2">
          <div className="divide-y rounded-md border">
            {items.map((it) => (
              <div className="p-3 sm:p-4" key={String(it.id)}>
                <div className="flex items-start md:items-center gap-3">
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

                    {/* Mobile quantity controls */}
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

                  {/* Remove button — mobile */}
                  <button
                    type="button"
                    onClick={() => remove(String(it.id))}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-gray-500 hover:bg-gray-100 md:hidden"
                    aria-label="Supprimer l'article"
                    title="Supprimer l'article"
                  >
                    ×
                  </button>

                  {/* Desktop quantity controls */}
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

        <aside className="h-max space-y-4 lg:sticky lg:top-6">
          <Totals
            items={items}
            footer={
              <button
                type="button"
                onClick={onNext}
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
}
