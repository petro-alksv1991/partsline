import { useMemo } from "react";
import { toEUR, deliveryPrice } from "@/utils/cart/cart.utils";
import type { CartItemRow } from "@/types/cart.type";

export function Totals({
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
