"use client";

import { getQuantity } from "@/utils/pages/product.helper";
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
    <div className="relative flex flex-col items-end gap-1">
      {quantityStock > 0 && <span
        className="inline-flex items-center px-3 py-1 rounded-full bg-green-100 text-xs text-green-800"
      >
        Entrepôt de transit: {qtyStock}
      </span>}

      {quantityStore > 0 &&
        <div className="relative">
          <span
            className="cursor-pointer inline-flex items-center rounded-full bg-green-100 px-3 py-1 text-xs text-green-800"
            onMouseEnter={() => setVisible(true)}
            onMouseLeave={() => setVisible(false)}
          >
            En stock: {qtyStore}
          </span>
          {visible &&  (
            <div className="absolute mt-[0.25rem] right-0  px-3 py-2 bg-black/80 text-white text-xs uppercase rounded-md shadow-lg">
              <span>Gonesse</span>
            </div>
          )}
        </div>
      }
    </div>
  );
}
