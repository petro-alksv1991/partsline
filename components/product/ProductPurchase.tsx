"use client";

import { useState } from "react";
import { ShoppingCart } from "lucide-react";
import AddToCartButton from "@/components/cart/AddToCartButton";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";

type ProductInput = {
  id: string;
  title: string;
  price: number;
  image?: string;
  sku?: string;
  slug?: string;
  code?: string;
  description?: string | null;
  quantity: number;
};

export default function ProductPurchase({
  product,
  formattedPrice,
}: {
  product: ProductInput;
  formattedPrice: string;
}) {
  const [qty, setQty] = useState(1);
  const cartProduct = {
    ...product,
    description: product.description ?? undefined,
  };

  return (
    <>
      <div className="flex items-center gap-3">
        <InputGroup className="h-11 w-28 shrink-0">
          <InputGroupAddon>
            <InputGroupButton
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              aria-label="Réduire la quantité"
            >
              −
            </InputGroupButton>
          </InputGroupAddon>
          <InputGroupInput
            readOnly
            value={qty}
            aria-label="Quantité"
            className="text-center"
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              onClick={() => setQty((q) => q + 1)}
              aria-label="Augmenter la quantité"
            >
              +
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>

        <AddToCartButton
          product={cartProduct}
          qty={qty}
          label="Ajouter au panier"
          variant="orange"
          icon={<ShoppingCart data-icon="inline-start" />}
          className="h-11 flex-1 rounded-lg px-4 text-sm uppercase md:h-11"
        />
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background px-4 py-3 md:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-3">
          <div className="min-w-0">
            <div className="text-lg font-semibold leading-none">{formattedPrice}</div>
            <div className="mt-1 text-xs text-muted-foreground">TVA incluse</div>
          </div>
          <AddToCartButton
            product={cartProduct}
            qty={qty}
            label="Ajouter au panier"
            variant="orange"
            icon={<ShoppingCart data-icon="inline-start" />}
            className="h-11 min-w-0 flex-1 rounded-lg px-3 text-xs uppercase"
          />
        </div>
      </div>
    </>
  );
}
