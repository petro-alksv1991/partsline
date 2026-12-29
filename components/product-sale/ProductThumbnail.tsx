import Image from "next/image"
import { cn } from "@/lib/utils"

type ProductThumbnailProps = {
  image: string | null
  title: string
  size?: "sm" | "md"
}

export function ProductThumbnail({ image, title, size = "sm" }: ProductThumbnailProps) {
  const isMd = size === "md"
  const px = isMd ? 40 : 32

  return (
    <span
      className={cn(
        "shrink-0 overflow-hidden rounded bg-muted flex items-center justify-center",
        isMd ? "size-10" : "size-8",
      )}
    >
      {image ? (
        <Image
          src={image}
          alt={title}
          width={px}
          height={px}
          className={cn("object-cover", isMd ? "size-10" : "size-8")}
        />
      ) : (
        <span className={cn("text-muted-foreground/40", isMd ? "size-5" : "size-4")}>
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3 21h18M3 3h18" />
          </svg>
        </span>
      )}
    </span>
  )
}
