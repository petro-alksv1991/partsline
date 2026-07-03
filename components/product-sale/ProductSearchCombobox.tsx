"use client"

import Image from "next/image"
import type { SearchProduct, SaleItem } from "./types"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"

type ProductSearchComboboxProps = {
  items: SaleItem[]
  searchResults: SearchProduct[]
  open: boolean
  inputValue: string
  onOpenChange: (open: boolean) => void
  onInputValueChange: (value: string, meta: { reason: string }) => void
  onValueChange: (product: SearchProduct | null) => void
}

export function ProductSearchCombobox({
  items,
  searchResults,
  open,
  inputValue,
  onOpenChange,
  onInputValueChange,
  onValueChange,
}: ProductSearchComboboxProps) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-foreground">Пошук товару</p>
      <Combobox
        items={searchResults}
        itemToStringValue={(p: SearchProduct) => p.title}
        filter={null}
        open={open}
        value={null}
        onOpenChange={onOpenChange}
        inputValue={inputValue}
        onInputValueChange={onInputValueChange}
        onValueChange={onValueChange}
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
              const addedItem = items.find((item) => item.productId === product.id)
              const atMax = !!addedItem && addedItem.quantity >= addedItem.quantityStore
              const isDisabled = outOfStock || atMax

              return (
                <ComboboxItem
                  key={product.id}
                  value={product}
                  disabled={isDisabled}
                  className={isDisabled ? "text-muted-foreground" : undefined}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className="size-8 shrink-0 overflow-hidden rounded bg-muted flex items-center justify-center">
                        {product.image ? (
                          <Image
                            src={product.image}
                            alt={product.title}
                            width={32}
                            height={32}
                            className="size-8 object-cover"
                          />
                        ) : (
                          <span className="size-4 text-muted-foreground/40">
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3 21h18M3 3h18" />
                            </svg>
                          </span>
                        )}
                      </span>
                      <span>{product.title}</span>
                    </span>
                    {outOfStock || atMax ? (
                      <span className="text-xs text-muted-foreground">Немає в наявності</span>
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
    </div>
  )
}
