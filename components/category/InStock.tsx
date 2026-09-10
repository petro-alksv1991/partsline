import { getQuantity } from "@/utils/pages/product.helper";
import { cn } from "@/lib/utils";

export default function InStock({
  quantityStock,
  quantityStore,
  className,
}: {
  quantityStock: number;
  quantityStore: number;
  className?: string;
}) {
  const qtyStock = getQuantity(quantityStock);
  const qtyStore = getQuantity(quantityStore);
  return (
    <div className={cn("relative flex flex-col items-end gap-1", className)}>
      {quantityStock > 0 && (
        <span className="inline-flex items-center rounded-full bg-cyan-50 px-3 py-1 text-xs text-cyan-700">
          Entrepôt de transit: {qtyStock}
        </span>
      )}

      {quantityStore > 0 && (
        <span className="inline-flex items-center rounded-full bg-green-100 px-3 py-1 text-xs text-green-800">
          En stock: {qtyStore}
        </span>
      )}
    </div>
  );
}
