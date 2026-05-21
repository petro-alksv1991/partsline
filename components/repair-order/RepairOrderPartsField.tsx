"use client"

import { useState, useRef, useEffect } from "react"
import { X } from "lucide-react"

import { searchProductsForRepairOrder } from "@/actions/admin/repair-order.actions"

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
}

type PartItem = {
  uid: string
  title: string
}

type RepairOrderPartsFieldProps = {
  defaultParts?: string[]
  onChange: (parts: string[]) => void
}

export function RepairOrderPartsField({ defaultParts = [], onChange }: RepairOrderPartsFieldProps) {
  const [inputValue, setInputValue] = useState("")
  const [searchResults, setSearchResults] = useState<SearchProduct[]>([])
  const [open, setOpen] = useState(false)
  const [parts, setParts] = useState<PartItem[]>(() =>
    defaultParts.map((p) => ({ uid: generateUUID(), title: p }))
  )

  const debounceRef = useRef(null)

  useEffect(() => {
    onChange(parts.map((p) => p.title))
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
      setSearchResults(results.map((r) => ({ id: r.id, title: r.title })))
    }, 300)
  }

  function handleValueChange(product: SearchProduct | null) {
    if (!product) return
    setParts((prev) => [...prev, { uid: generateUUID(), title: product.title }])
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
            {(product: SearchProduct) => (
              <ComboboxItem key={product.id} value={product}>
                {product.title}
              </ComboboxItem>
            )}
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
