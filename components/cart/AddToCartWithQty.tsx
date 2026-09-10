"use client";

import { useState, type ReactNode } from "react";
import AddToCartButton from "@/components/cart/AddToCartButton";

type ProductInput = {
  id?: string | number;
  title?: string;
  price: number;
  image: string;
  productId?: string | number;
  sku?: string | number;
  slug?: string;
  code?: string | number;
  name?: string;
  description?: string;
  quantity: number;
};

export default function AddToCartWithQty({
  product,
  className,
  label,
  hideQtyOnMobile = false,
  hideQty = false,
  variant,
  icon,
}: {
  product: ProductInput;
  className?: string;
  label?: string;
  hideQtyOnMobile?: boolean;
  hideQty?: boolean;
  variant?: "default" | "orange";
  icon?: ReactNode;
}) {
  const [qty, setQty] = useState<number>(1);
  const dec = () => {
    setQty((q) => Math.max(1, q - 1));
  };
  const inc = () => {
    setQty((q) => q + 1);
  };

  return (
    <div
      className={`flex flex-col items-start flex-wrap${hideQty ? '' : ' gap-3'}`}
      data-product-card
    >
      {!hideQty && (
      <div className={`flex gap-3 items-center${hideQtyOnMobile ? ' hidden md:flex' : ''}`}>
        {label && <span className="text-sm text-gray-700">{label}</span>}
        <div className="inline-flex items-center overflow-hidden rounded-lg border">
          <button
            type="button"
            onClick={dec}
            className="px-3 py-1.5"
            aria-label="Réduire la quantité"
          >
            −
          </button>
          <input
            name="qty"
            type="number"
            min={1}
            disabled={true}
            value={qty}
            aria-label="Quantity of the product"
            className="w-14 border-l border-r px-2 py-1.5 text-center"
          />
          <button
            type="button"
            onClick={inc}
            className="px-3 py-1.5"
            aria-label="Augmenter la quantité"
          >
            +
          </button>
        </div>
      </div>
      )}

      <AddToCartButton
        product={product}
        qty={qty}
        label="Ajouter au panier"
        className={className ?? "px-4 py-2 text-sm"}
        variant={variant}
        icon={icon}
      />
    </div>
  );
}
