"use client"

import Image from "next/image"
import { X, Minus, Plus } from "lucide-react"
import type { SaleItem } from "./types"
import { QuantityInput } from "./QuantityInput"
import { PriceUtils } from "@/utils/common/price.utils"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

type ProductSaleTableProps = {
  items: SaleItem[]
  onSelectItem: (item: SaleItem) => void
  onRemoveItem?: (uid: string) => void
  onUpdateQuantity?: (uid: string, delta: number) => void
  onSetItemQuantity?: (uid: string, value: number) => void
  readOnly?: boolean
}

export function ProductSaleTable({
  items,
  onSelectItem,
  onRemoveItem,
  onUpdateQuantity,
  onSetItemQuantity,
  readOnly = false,
}: ProductSaleTableProps) {
  const totalAmount = items.reduce((sum, item) => sum + item.price * item.quantity, 0)

  if (items.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-dashed py-8 text-sm text-muted-foreground">
        Товари ще не додані
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-12" />
            <TableHead className="text-muted-foreground">Назва товару</TableHead>
            <TableHead className="w-32 text-muted-foreground">Ціна</TableHead>
            <TableHead className="w-40 text-muted-foreground">Кількість</TableHead>
            {!readOnly && <TableHead className="w-10" />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.uid}>
              <TableCell className="pl-4 pr-0">
                <div className="size-10 shrink-0 overflow-hidden rounded bg-muted flex items-center justify-center">
                  {item.image ? (
                    <Image
                      src={item.image}
                      alt={item.title}
                      width={40}
                      height={40}
                      className="size-10 object-cover"
                    />
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" className="size-5 text-muted-foreground/30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3 21h18M3 3h18" />
                    </svg>
                  )}
                </div>
              </TableCell>
              <TableCell className="font-medium">
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="text-left text-blue-600 hover:text-blue-700 hover:underline underline-offset-4 transition-colors cursor-pointer"
                >
                  {item.title}
                </button>
              </TableCell>
              <TableCell className="tabular-nums text-muted-foreground">
                {PriceUtils.formatPrice(item.price)}
              </TableCell>
              <TableCell>
                {readOnly ? (
                  <span className="tabular-nums">{item.quantity}</span>
                ) : (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onUpdateQuantity?.(item.uid, -1)}
                      disabled={item.quantity <= 1}
                      className="size-7 p-0 text-muted-foreground"
                    >
                      <Minus className="size-3" />
                    </Button>
                    <QuantityInput
                      value={item.quantity}
                      max={item.quantityStore}
                      onChange={(v) => onSetItemQuantity?.(item.uid, v)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onUpdateQuantity?.(item.uid, 1)}
                      disabled={item.quantity >= item.quantityStore}
                      className="size-7 p-0 text-muted-foreground"
                    >
                      <Plus className="size-3" />
                    </Button>
                  </div>
                )}
              </TableCell>
              {!readOnly && (
                <TableCell className="pr-3 text-right">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onRemoveItem?.(item.uid)}
                    className="size-7 p-0 text-muted-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                  >
                    <X data-icon className="size-3.5" />
                  </Button>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/30 px-4 py-3">
        <span className="text-sm text-muted-foreground">Загальна сума:</span>
        <span className="text-sm font-semibold tabular-nums">
          {PriceUtils.formatPrice(totalAmount)}
        </span>
      </div>
    </div>
  )
}
