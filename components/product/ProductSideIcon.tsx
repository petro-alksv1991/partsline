import Image from "next/image";
import {
  PRODUCT_SIDE_LABELS_FR,
  isProductSide,
  productSideImage,
} from "@/lib/product-sides";
import { cn } from "@/lib/utils";

export default function ProductSideIcon({
  side,
  className,
  labeled = false,
}: {
  side?: string | null;
  className?: string;
  labeled?: boolean;
}) {
  const src = productSideImage(side);
  if (!src || !isProductSide(side)) return null;

  const label = PRODUCT_SIDE_LABELS_FR[side];
  const image = (
    <Image
      src={src}
      alt={label}
      title={label}
      width={72}
      height={108}
      className={cn("h-10 w-auto shrink-0 self-start object-contain", className)}
    />
  );

  if (!labeled) return image;

  return (
    <div className="mt-1.5 flex items-center gap-2">
      {image}
      <div className="flex min-w-0 flex-col leading-tight">
        <span className="text-[11px] text-gray-500 md:text-xs">Côté</span>
        <span className="text-xs font-medium text-gray-900 md:text-sm">{label}</span>
      </div>
    </div>
  );
}
