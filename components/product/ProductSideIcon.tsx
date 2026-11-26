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
}: {
  side?: string | null;
  className?: string;
}) {
  const src = productSideImage(side);
  if (!src || !isProductSide(side)) return null;

  const label = PRODUCT_SIDE_LABELS_FR[side];

  return (
    <Image
      src={src}
      alt={label}
      title={label}
      width={72}
      height={108}
      className={cn("h-10 w-auto shrink-0 self-start object-contain", className)}
    />
  );
}
