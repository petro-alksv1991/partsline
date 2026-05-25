"use client"

import { useState, useRef, useEffect } from "react"
import { X } from "lucide-react"

import { searchProductsForRepairOrder } from "@/actions/admin/repair-order.actions"
import type { RepairOrderPartInput } from "@/validators/repair-order.schema"

import { Button } from "@/components/ui/button"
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

type SearchProduct = {
  id: number
  title: string
  quantityStore: number
}

type PartItem = {
  uid: string
  productId: number | null
  title: string
}

type RepairOrderPartsFieldProps = {
  defaultParts?: RepairOrderPartInput[]
  onChange: (parts: RepairOrderPartInput[]) => void
}

export function RepairOrderPartsField({ defaultParts = [], onChange }: RepairOrderPartsFieldProps) {
  const [inputValue, setInputValue] = useState("")
  const [searchResults, setSearchResults] = useState<SearchProduct[]>([])
  const [open, setOpen] = useState(false)
  const [parts, setParts] = useState<PartItem[]>(() =>
    defaultParts.map((part) => ({
      uid: generateUUID(),
      productId: part.productId ?? null,
      title: part.title,
    })),
  )

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    onChange(parts.map(({ productId, title }) => ({ productId: productId ?? null, title })))
  }, [parts, onChange])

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
        })),
      )
    }, 300)
  }

  function handleValueChange(product: SearchProduct | null) {
    if (!product || product.quantityStore <= 0) return

    setParts((prev) => [
      ...prev,
      {
        uid: generateUUID(),
        productId: product.id,
        title: product.title,
      },
    ])
    setInputValue("")
    setOpen(false)
  }

  function removePart(uid: string) {
    setParts((prev) => prev.filter((p) => p.uid !== uid))
  }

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

              return (
                <ComboboxItem
                  key={product.id}
                  value={product}
                  disabled={outOfStock}
                  className={outOfStock ? "text-muted-foreground" : undefined}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span>{product.title}</span>
                    {outOfStock && (
                      <span className="text-xs text-muted-foreground">Немає на складі</span>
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-muted-foreground">Назва запчастини</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {parts.map((part) => (
                <TableRow key={part.uid}>
                  <TableCell className="font-medium">{part.title}</TableCell>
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
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="flex items-center justify-center rounded-lg border border-dashed py-8 text-sm text-muted-foreground">
          Запчастини ще не додані
        </div>
      )}
    </div>
  )
}
