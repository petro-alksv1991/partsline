"use client"

import { useState, useRef, useEffect } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { Minus, Plus, X } from "lucide-react"
import { cn } from "@/lib/utils"

import { searchProductsForRepairOrder } from "@/actions/admin/repair-order.actions"
import type { RepairOrderPartInput } from "@/validators/repair-order.schema"

import { ProductThumbnail } from "@/components/product-sale/ProductThumbnail"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { generateUUID } from "@/utils/common/uuid.utils"
import { PriceUtils } from "@/utils/common/price.utils"

type SearchProduct = {
  id: number
  title: string
  quantityStore: number
  price: number
  image: string | null
}

type DefaultPartItem = {
  productId: number | null
  title: string
  qty: number
  quantityStore?: number
  price?: number | null
  image?: string | null
}

type PartItem = {
  uid: string
  productId: number | null
  title: string
  qty: number
  quantityStore: number
  productDeleted: boolean
  price: number | null
  image: string | null
}

type RepairOrderPartsFieldProps = {
  defaultParts?: DefaultPartItem[]
  onChange: (parts: RepairOrderPartInput[]) => void
  onValidChange?: (isValid: boolean) => void
  onOutOfStockChange?: (hasOutOfStock: boolean) => void
}

type QuantityInputProps = {
  value: number
  max?: number
  disabled?: boolean
  highlighted?: boolean
  onChange: (value: number) => void
}

function QuantityInput({ value, max, disabled, highlighted, onChange }: QuantityInputProps) {
  const [inputVal, setInputVal] = useState(String(value))

  useEffect(() => {
    setInputVal(String(value))
  }, [value])

  function handleBlur() {
    const parsed = parseInt(inputVal) || 1
    const clamped = max !== undefined ? Math.min(Math.max(1, parsed), max) : Math.max(1, parsed)
    onChange(clamped)
    setInputVal(String(clamped))
  }

  return (
    <Input
      type="number"
      min={1}
      max={max}
      value={inputVal}
      disabled={disabled}
      onChange={(e) => setInputVal(e.target.value)}
      onBlur={handleBlur}
      className={cn(
        "h-7 w-12 px-1 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        highlighted && "border-destructive/60 text-destructive",
      )}
    />
  )
}

function isPartOutOfStock(part: PartItem): boolean {
  return part.productId !== null && !part.productDeleted && part.quantityStore <= 0
}

function isPartInvalid(part: PartItem): boolean {
  if (part.productId === null) return false
  if (part.productDeleted) return true
  if (part.quantityStore <= 0) return false
  return part.qty > part.quantityStore
}

function isPartHighlighted(part: PartItem): boolean {
  return isPartInvalid(part) || isPartOutOfStock(part)
}

export function RepairOrderPartsField({
  defaultParts = [],
  onChange,
  onValidChange,
  onOutOfStockChange,
}: RepairOrderPartsFieldProps) {
  const [inputValue, setInputValue] = useState("")
  const [searchResults, setSearchResults] = useState<SearchProduct[]>([])
  const [open, setOpen] = useState(false)
  const [parts, setParts] = useState<PartItem[]>(() =>
    defaultParts.map((part) => {
      const productDeleted = part.quantityStore === undefined
      return {
        uid: generateUUID(),
        productId: part.productId ?? null,
        title: part.title,
        qty: part.qty,
        quantityStore: part.quantityStore ?? 9999,
        productDeleted,
        price: part.price,
        image: part.image ?? null,
      }
    }),
  )

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tableScrollRef = useRef<HTMLDivElement>(null)

  const virtualizer = useVirtualizer({
    count: parts.length,
    getScrollElement: () => tableScrollRef.current,
    estimateSize: () => 57,
    overscan: 5,
  })

  useEffect(() => {
    onChange(
      parts.map(({ productId, title, qty, price }) => ({
        productId: productId ?? null,
        title,
        qty,
        price: price ?? 0,
      })),
    )
    onValidChange?.(!parts.some(isPartInvalid))
    onOutOfStockChange?.(parts.some(isPartOutOfStock))
  }, [parts, onChange, onValidChange, onOutOfStockChange])

  function handleInputValueChange(value: string, { reason }: { reason: string }) {
    if (reason === "item-press") {
      setInputValue("")
      setSearchResults([])
      setOpen(false)
      return
    }

    setInputValue(value)

    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (!value.trim()) {
      setSearchResults([])
      setOpen(false)
      return
    }

    debounceRef.current = setTimeout(async () => {
      const results = await searchProductsForRepairOrder(value)
      setSearchResults(
        results.map((r) => ({
          id: r.id,
          title: r.title,
          quantityStore: r.quantityStore,
          price: r.price,
          image: r.image,
        })),
      )
    }, 300)
  }

  function handleValueChange(product: SearchProduct | null) {
    if (!product) return

    setParts((prev) => {
      const existing = prev.find((p) => p.productId === product.id)
      if (existing) {
        return prev.map((p) =>
          p.uid === existing.uid
            ? {
                ...p,
                qty:
                  p.quantityStore <= 0
                    ? p.qty + 1
                    : Math.min(p.qty + 1, p.quantityStore),
              }
            : p,
        )
      }
      return [
        ...prev,
        {
          uid: generateUUID(),
          productId: product.id,
          title: product.title,
          qty: 1,
          quantityStore: product.quantityStore,
          productDeleted: false,
          price: product.price,
          image: product.image,
        },
      ]
    })

    setInputValue("")
    setOpen(false)
  }

  function updateQty(uid: string, value: number) {
    setParts((prev) =>
      prev.map((p) => {
        if (p.uid !== uid) return p
        const qty = Math.max(1, value)
        if (p.quantityStore <= 0) return { ...p, qty }
        return { ...p, qty: Math.min(qty, p.quantityStore) }
      }),
    )
  }

  function removePart(uid: string) {
    setParts((prev) => prev.filter((p) => p.uid !== uid))
  }

  const totalAmount = parts.reduce((sum, part) => sum + (part.price ?? 0) * part.qty, 0)

  return (
    <div className="mt-6 space-y-3">
      <p className="text-sm font-medium text-foreground">Запчастини</p>

      <Combobox
        items={searchResults}
        itemToStringValue={(p: SearchProduct) => p.title}
        filter={null}
        open={open}
        value={null}
        onOpenChange={setOpen}
        inputValue={inputValue}
        onInputValueChange={handleInputValueChange}
        onValueChange={handleValueChange}
        openOnInputClick={false}
      >
        <ComboboxInput
          placeholder="Введіть назву, код або крос-код товару..."
          showTrigger={false}
          className="w-full"
        />
        <ComboboxContent>
          <ComboboxEmpty>Товарів не знайдено</ComboboxEmpty>
          <ComboboxList>
            {(product: SearchProduct) => {
              const outOfStock = product.quantityStore <= 0
              const currentQtyInList =
                parts.find((p) => p.productId === product.id)?.qty ?? 0
              const remaining = product.quantityStore - currentQtyInList
              const atMax = currentQtyInList > 0 && remaining <= 0

              return (
                <ComboboxItem
                  key={product.id}
                  value={product}
                  disabled={atMax}
                  className={atMax ? "text-muted-foreground" : undefined}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <ProductThumbnail image={product.image} title={product.title} />
                      <span>{product.title}</span>
                    </span>
                    {outOfStock ? (
                      <span className="text-xs text-muted-foreground">Немає на складі</span>
                    ) : atMax ? (
                      <span className="text-xs text-muted-foreground">Немає на складі</span>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        На складі: {product.quantityStore}
                      </span>
                    )}
                  </span>
                </ComboboxItem>
              )
            }}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>

      {parts.length > 0 ? (
        <div className="overflow-hidden rounded-lg border border-border">
          <div
            ref={tableScrollRef}
            className="overflow-y-auto"
            style={{ maxHeight: "400px" }}
          >
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background">
                <TableRow>
                  <TableHead className="w-12" />
                  <TableHead className="text-muted-foreground">Назва запчастини</TableHead>
                  <TableHead className="w-24 text-muted-foreground">Ціна</TableHead>
                  <TableHead className="w-36 text-muted-foreground">Кількість</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {virtualizer.getVirtualItems().length > 0 && (
                  <tr style={{ height: `${virtualizer.getVirtualItems()[0].start}px` }} />
                )}
                {virtualizer.getVirtualItems().map((virtualItem) => {
                  const part = parts[virtualItem.index]
                  const outOfStock = isPartOutOfStock(part)
                  const highlighted = isPartHighlighted(part)
                  return (
                    <TableRow
                      key={part.uid}
                      data-index={virtualItem.index}
                      ref={virtualizer.measureElement}
                      className={highlighted ? "bg-destructive/5" : undefined}
                    >
                      <TableCell className="pl-4 pr-0">
                        <ProductThumbnail image={part.image} title={part.title} size="md" />
                      </TableCell>
                      <TableCell className="font-medium">
                        <div className="flex flex-col gap-0.5">
                          <span className={cn(highlighted && "text-destructive")}>{part.title}</span>
                          {part.productDeleted && (
                            <span className="text-xs font-normal text-destructive">
                              Товар було видалено зі складу
                            </span>
                          )}
                          {outOfStock && (
                            <span className="text-xs font-normal text-destructive">
                              Немає на складі
                            </span>
                          )}
                          {!part.productDeleted && !outOfStock && part.qty > part.quantityStore && (
                            <span className="text-xs font-normal text-destructive">
                              На складі лише {part.quantityStore} шт.
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums text-muted-foreground">
                        {PriceUtils.formatPrice(part.price)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={part.qty <= 1 || part.productDeleted}
                            onClick={() => updateQty(part.uid, part.qty - 1)}
                            className={cn("size-7 p-0", highlighted && "border-destructive/40")}
                          >
                            <Minus data-icon className="size-3" />
                          </Button>
                          <QuantityInput
                            value={part.qty}
                            max={outOfStock ? undefined : part.quantityStore}
                            disabled={part.productDeleted}
                            highlighted={highlighted}
                            onChange={(v) => updateQty(part.uid, v)}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={
                              part.productDeleted ||
                              (!outOfStock && part.qty >= part.quantityStore)
                            }
                            onClick={() => updateQty(part.uid, part.qty + 1)}
                            className={cn("size-7 p-0", highlighted && "border-destructive/40")}
                          >
                            <Plus data-icon className="size-3" />
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell className="pr-3 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => removePart(part.uid)}
                          className="size-7 p-0 text-muted-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                        >
                          <X data-icon className="size-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
                {virtualizer.getVirtualItems().length > 0 && (
                  <tr
                    style={{
                      height: `${virtualizer.getTotalSize() - virtualizer.getVirtualItems().at(-1)!.end}px`,
                    }}
                  />
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/30 px-4 py-3">
            <span className="text-sm text-muted-foreground">Загальна сума:</span>
            <span className="text-sm font-semibold tabular-nums">{PriceUtils.formatPrice(totalAmount)}</span>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center rounded-lg border border-dashed py-8 text-sm text-muted-foreground">
          Запчастини ще не додані
        </div>
      )}
    </div>
  )
}
