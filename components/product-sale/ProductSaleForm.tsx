"use client"

import { useState, useRef, useTransition, useCallback } from "react"
import { useRouter } from "next/navigation"
import { X } from "lucide-react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { searchProductsForSale, createProductSale, updateProductSale } from "@/actions/admin/product-sale.action"
import type { ProductSaleWithItems } from "@/types/product-sale.type"
import type { ProductSaleItemInput } from "@/validators/product-sale.schema"
import { Status } from "@/utils/common/status-action.utils"
import { runAdminAction } from "@/utils/admin/admin-action.client"
import { PriceUtils } from "@/utils/common/price.utils"
import { generateUUID } from "@/utils/common/uuid.utils"

import Image from "next/image"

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

type SearchProduct = {
  id: number
  title: string
  quantityStore: number
  price: number
  image: string | null
}

type SaleItem = {
  uid: string
  productId: number | null
  title: string
  price: number
  quantityStore: number
  image: string | null
}

type ProductSaleFormProps = {
  sale?: ProductSaleWithItems
}

function toSaleItems(sale: ProductSaleWithItems): SaleItem[] {
  return sale.items.map((item) => ({
    uid: generateUUID(),
    productId: item.productId ?? null,
    title: item.title,
    price: PriceUtils.convertDecimalToNumber(item.price),
    quantityStore: item.quantityStore,
    image: item.image ?? null,
  }))
}

export default function ProductSaleForm({ sale }: ProductSaleFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const isEditing = !!sale

  const [items, setItems] = useState<SaleItem[]>(() =>
    sale ? toSaleItems(sale) : [],
  )

  const [inputValue, setInputValue] = useState("")
  const [searchResults, setSearchResults] = useState<SearchProduct[]>([])
  const [open, setOpen] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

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
      const results = await searchProductsForSale(value)
      setSearchResults(results)
      setOpen(true)
    }, 300)
  }

  function handleValueChange(product: SearchProduct | null) {
    if (!product) return

    setItems((prev) => {
      const alreadyAdded = prev.some((item) => item.productId === product.id)
      if (alreadyAdded) return prev

      return [
        ...prev,
        {
          uid: generateUUID(),
          productId: product.id,
          title: product.title,
          price: product.price,
          quantityStore: product.quantityStore,
          image: product.image,
        },
      ]
    })

    setInputValue("")
    setOpen(false)
  }

  function removeItem(uid: string) {
    setItems((prev) => prev.filter((item) => item.uid !== uid))
  }

  const buildPayload = useCallback((): ProductSaleItemInput[] => {
    return items.map(({ productId, title, price, quantityStore, image }) => ({
      productId: productId ?? null,
      title,
      price,
      quantityStore,
      image: image ?? null,
    }))
  }, [items])

  function handleSubmit() {
    if (items.length === 0) {
      toast.error("Додайте хоча б один товар")
      return
    }

    startTransition(async () => {
      const payload = { items: buildPayload() }
      const result = await runAdminAction(() =>
        isEditing ? updateProductSale(sale.id, payload) : createProductSale(payload),
      )
      if (!result) return

      if (result.status === Status.ERROR) {
        toast.error(result.message)
        return
      }

      toast.success(result.message)
      router.push("/admin/sales")
    })
  }

  const totalAmount = items.reduce((sum, item) => sum + item.price, 0)

  return (
    <div className="rounded-lg border bg-white p-6 space-y-6">
      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">Пошук товару</p>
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
                const alreadyAdded = items.some((item) => item.productId === product.id)
                const outOfStock = product.quantityStore <= 0

                return (
                  <ComboboxItem
                    key={product.id}
                    value={product}
                    disabled={alreadyAdded}
                    className={alreadyAdded ? "text-muted-foreground" : undefined}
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
                      {alreadyAdded ? (
                        <span className="text-xs text-muted-foreground">Вже додано</span>
                      ) : outOfStock ? (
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
      </div>

      {items.length > 0 ? (
        <div className="overflow-hidden rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12" />
                <TableHead className="text-muted-foreground">Назва товару</TableHead>
                <TableHead className="w-32 text-muted-foreground">Ціна</TableHead>
                <TableHead className="w-32 text-muted-foreground">На складі</TableHead>
                <TableHead className="w-10" />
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
                  <TableCell className="font-medium">{item.title}</TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {PriceUtils.formatPrice(item.price)}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {item.quantityStore <= 0 ? (
                      <span className="text-destructive text-xs">Немає на складі</span>
                    ) : (
                      item.quantityStore
                    )}
                  </TableCell>
                  <TableCell className="pr-3 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => removeItem(item.uid)}
                      className="size-7 p-0 text-muted-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                    >
                      <X data-icon className="size-3.5" />
                    </Button>
                  </TableCell>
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
      ) : (
        <div className="flex items-center justify-center rounded-lg border border-dashed py-8 text-sm text-muted-foreground">
          Товари ще не додані
        </div>
      )}

      <div className="flex justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push("/admin/sales")}
          disabled={isPending}
        >
          Скасувати
        </Button>
        <Button type="button" onClick={handleSubmit} disabled={isPending || items.length === 0}>
          {isPending && <Loader2 className="animate-spin" />}
          {isPending ? "Збереження..." : "Зберегти"}
        </Button>
      </div>
    </div>
  )
}
