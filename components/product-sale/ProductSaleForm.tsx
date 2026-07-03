"use client"

import { useState, useRef, useTransition, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { searchProductsForSale, createProductSale, updateProductSale } from "@/actions/admin/product-sale.action"
import type { ProductSaleWithItems } from "@/types/product-sale.type"
import type { ProductSaleItemInput } from "@/validators/product-sale.schema"
import { Status } from "@/utils/common/status-action.utils"
import { runAdminAction } from "@/utils/admin/admin-action.client"
import { PriceUtils } from "@/utils/common/price.utils"
import { generateUUID } from "@/utils/common/uuid.utils"

import type { SearchProduct, SaleItem } from "./types"
import { ProductSearchCombobox } from "./ProductSearchCombobox"
import { ProductSaleTable } from "./ProductSaleTable"
import { ProductInfoModal } from "./ProductInfoModal"

import { Button } from "@/components/ui/button"

type ProductSaleFormProps = {
  sale?: ProductSaleWithItems
}

function toSaleItems(sale: ProductSaleWithItems): SaleItem[] {
  return sale.items.map((item) => ({
    uid: generateUUID(),
    productId: item.productId ?? null,
    title: item.title,
    price: PriceUtils.convertDecimalToNumber(item.price),
    quantity: item.quantity,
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
  const [selectedItem, setSelectedItem] = useState<SaleItem | null>(null)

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
    if (product.quantityStore <= 0) return

    setItems((prev) => {
      const existing = prev.find((item) => item.productId === product.id)

      if (existing) {
        return prev.map((item) =>
          item.uid === existing.uid
            ? { ...item, quantity: Math.min(item.quantity + 1, item.quantityStore) }
            : item,
        )
      }

      return [
        ...prev,
        {
          uid: generateUUID(),
          productId: product.id,
          title: product.title,
          price: product.price,
          quantity: 1,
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

  function updateQuantity(uid: string, delta: number) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.uid !== uid) return item
        const next = Math.min(Math.max(1, item.quantity + delta), item.quantityStore)
        return { ...item, quantity: next }
      }),
    )
  }

  function setItemQuantity(uid: string, value: number) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.uid !== uid) return item
        const next = Math.min(Math.max(1, value), item.quantityStore)
        return { ...item, quantity: next }
      }),
    )
  }

  const buildPayload = useCallback((): ProductSaleItemInput[] => {
    return items.map(({ productId, title, price, quantity, quantityStore, image }) => ({
      productId: productId ?? null,
      title,
      price,
      quantity,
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

  return (
    <div className="rounded-lg border bg-white p-6 space-y-6">
      <ProductSearchCombobox
        items={items}
        searchResults={searchResults}
        open={open}
        inputValue={inputValue}
        onOpenChange={setOpen}
        onInputValueChange={handleInputValueChange}
        onValueChange={handleValueChange}
      />

      <ProductSaleTable
        items={items}
        onSelectItem={setSelectedItem}
        onRemoveItem={removeItem}
        onUpdateQuantity={updateQuantity}
        onSetItemQuantity={setItemQuantity}
      />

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

      <ProductInfoModal item={selectedItem} onClose={() => setSelectedItem(null)} />
    </div>
  )
}
