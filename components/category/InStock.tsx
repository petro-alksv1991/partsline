"use client";

import { getQuantity } from "@/helpers/product.helper";
import { useState } from "react";

export default function InStock({
  quantityStock,
  quantityStore,
}: {
  quantityStock: number;
  quantityStore: number;
}) {
  const [visible, setVisible] = useState(false);
  const qtyStock = getQuantity(quantityStock);
  const qtyStore = getQuantity(quantityStore);
  return (
    <div className="relative text-end w-[140px]">

      {quantityStock > 0 && <span
        className="inline-flex items-center px-3 py-1 text-xs text-red-500"
      >
        Disponible en stock {qtyStock}
      </span>}

      <span
        className="cursor-pointer inline-flex items-center rounded-full bg-green-100 px-3 py-1 text-xs text-green-800 mt-2"
        onMouseEnter={() => setVisible(true)}
        onMouseLeave={() => setVisible(false)}
      >
        En stock
      </span>
      {visible && quantityStore > 0 && (
        <div className="absolute mt-[0.25rem] right-0  px-3 py-2 bg-black/80 text-white text-xs uppercase rounded-md shadow-lg">
          <span>Gonesse: {qtyStore}</span>
        </div>
      )}
    </div>
  );
}
