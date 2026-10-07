"use client"

import { useState } from "react"
import { Check, ChevronDown, Clock, FileText, Package, X } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { cn } from "@/lib/utils"
import { toEUR } from "@/utils/cart/cart.utils"

type CustomerOrderItem = {
  id: number
  title: string
  qty: number
  price: string
  image?: string | null
}

export type CustomerOrder = {
  id: number
  createdAt: string
  status: string
  totalGross: string
  items: CustomerOrderItem[]
}

const STATUS_META: Record<
  string,
  { label: string; badge: string; dot: string; Icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }
> = {
  PENDING: {
    label: "En attente",
    badge: "bg-amber-50 text-amber-700",
    dot: "bg-amber-500",
    Icon: Clock,
  },
  PROCESSING: {
    label: "En cours",
    badge: "bg-blue-50 text-blue-700",
    dot: "bg-blue-500",
    Icon: Clock,
  },
  COMPLETED: {
    label: "Terminée",
    badge: "bg-green-50 text-green-700",
    dot: "bg-green-500",
    Icon: Check,
  },
  CANCELLED: {
    label: "Annulée",
    badge: "bg-red-50 text-red-700",
    dot: "bg-red-500",
    Icon: X,
  },
}

function formatOrderDate(value: string) {
  return new Date(value).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  })
}

function formatOrderMoney(value: string | number) {
  const amount = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(amount)) return "—"
  return toEUR(amount)
}

function OrderStatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status?.toUpperCase()] ?? {
    label: status,
    badge: "bg-gray-100 text-gray-600",
    dot: "bg-gray-400",
    Icon: Clock,
  }
  const Icon = meta.Icon

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
        meta.badge
      )}
    >
      <span className={cn("flex size-4 items-center justify-center rounded-full text-white", meta.dot)}>
        <Icon className="size-2.5" strokeWidth={3} />
      </span>
      {meta.label}
    </span>
  )
}

function OrderItems({ items }: { items: CustomerOrderItem[] }) {
  return (
    <div className="flex flex-col gap-4">
      {items.map((item) => (
        <div key={item.id} className="flex items-center gap-3 md:gap-4">
          <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-100 bg-gray-50 md:size-16">
            {item.image ? (
              <img src={item.image} alt={item.title} className="size-full object-contain" />
            ) : (
              <Package className="size-5 text-gray-300" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-gray-900 md:text-[15px]">{item.title}</p>
            <p className="text-xs text-gray-400">× {item.qty}</p>
          </div>
          <p className="shrink-0 text-sm font-semibold text-gray-900">
            {formatOrderMoney(item.price)}
          </p>
        </div>
      ))}
    </div>
  )
}

function OrderTotalBar({ total }: { total: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-3">
      <span className="flex items-center gap-2 text-sm text-gray-700">
        <FileText className="size-4 text-brand-red" />
        Total de la commande
      </span>
      <span className="text-base font-bold text-brand-red">{formatOrderMoney(total)}</span>
    </div>
  )
}

export function OrderCard({ order, defaultOpen = false }: { order: CustomerOrder; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <Card className="gap-0 rounded-2xl border border-gray-200 py-0 shadow-sm ring-0">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-4 py-4 text-left font-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-brand-red/30 md:gap-4 md:px-5 md:py-5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700">
            <Package className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-gray-900 md:text-base">
              Commande #{order.id}
            </span>
            <span className="block text-xs text-gray-500">{formatOrderDate(order.createdAt)}</span>
          </span>
          <OrderStatusBadge status={order.status} />
          <ChevronDown
            className={cn("size-5 shrink-0 text-gray-400 transition-transform", open && "rotate-180")}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="flex flex-col gap-4 px-4 pb-4 md:px-5 md:pb-5">
          <OrderItems items={order.items} />
          <OrderTotalBar total={order.totalGross} />
        </CollapsibleContent>
      </Collapsible>
    </Card>
  )
}

