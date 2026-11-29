import { CircleCheck, Truck } from "lucide-react";
import { getQuantity } from "@/utils/pages/product.helper";
import { cn } from "@/lib/utils";

export default function InStock({
  quantityStock,
  quantityStore,
  className,
  layout = "stack",
}: {
  quantityStock: number;
  quantityStore: number;
  className?: string;
  layout?: "stack" | "row";
}) {
  const qtyStock = getQuantity(quantityStock);
  const qtyStore = getQuantity(quantityStore);
  const row = layout === "row";
  return (
    <div
      className={cn(
        "relative flex gap-1",
        row ? "w-full flex-row flex-wrap items-center" : "flex-col items-end",
        className,
      )}
    >
      {quantityStock > 0 && (
        <span
          className={cn(
            "inline-flex items-center rounded-full",
            row
              ? "max-w-full min-w-0 items-start gap-1.5 whitespace-normal bg-sky-50 px-2.5 py-1 text-sm font-medium leading-snug text-sky-700"
              : "bg-cyan-50 px-3 py-1 text-xs text-cyan-700",
          )}
        >
          {row && <Truck className="size-4 shrink-0" aria-hidden="true" />}
          Entrepôt de transit: {qtyStock}
        </span>
      )}

      {quantityStore > 0 && (
        <span
          className={cn(
            "inline-flex items-center rounded-full",
            row
              ? "max-w-full min-w-0 items-start gap-1.5 whitespace-normal bg-green-50 px-2.5 py-1 text-sm font-medium leading-snug text-green-700"
              : "bg-green-100 px-3 py-1 text-xs text-green-800",
          )}
        >
          {row && <CircleCheck className="size-4 shrink-0" aria-hidden="true" />}
          En stock: {qtyStore}
        </span>
      )}
    </div>
  );
}
