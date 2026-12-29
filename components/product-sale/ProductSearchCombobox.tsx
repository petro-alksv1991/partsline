"use client"

import type { SearchProduct, SaleItem } from "./types"
import { ProductThumbnail } from "./ProductThumbnail"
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
                      <ProductThumbnail image={product.image} title={product.title} />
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
