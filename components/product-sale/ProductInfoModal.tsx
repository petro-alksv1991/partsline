"use client"

import Image from "next/image"
import type { SaleItem } from "./types"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type ProductInfoModalProps = {
  item: SaleItem | null
  onClose: () => void
}

export function ProductInfoModal({ item, onClose }: ProductInfoModalProps) {
  return (
    <Dialog open={!!item} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-w-2xl p-0 overflow-hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>{item?.title}</DialogTitle>
        </DialogHeader>
        <div className="relative w-full aspect-square bg-muted flex items-center justify-center">
          {item?.image ? (
            <Image
              src={item.image}
              alt={item?.title ?? ""}
              fill
              className="object-contain"
              sizes="512px"
            />
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" className="size-24 text-muted-foreground/30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3 21h18M3 3h18" />
            </svg>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
