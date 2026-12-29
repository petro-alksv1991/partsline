"use client"

import { useTransition, useCallback, useState, useEffect } from "react"
import { Loader2, AlertTriangle } from "lucide-react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import {
  repairOrderSchema,
  type RepairOrderFormValues,
  type RepairOrderPartInput,
} from "@/validators/repair-order.schema"
import type { RepairOrderWithParts } from "@/types/repair-order.type"
import { createRepairOrder, updateRepairOrder } from "@/actions/admin/repair-order.actions"
import { Status } from "@/utils/common/status-action.utils"
import { runAdminAction } from "@/utils/admin/admin-action.client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldError,
  FieldContent,
} from "@/components/ui/field"
import { RepairOrderPartsField } from "@/components/repair-order/RepairOrderPartsField"
import { PriceUtils } from "@/utils/common/price.utils"
import { cn } from "@/lib/utils"

type RepairOrderFormProps = {
  order?: RepairOrderWithParts
}

export default function RepairOrderForm({ order }: RepairOrderFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const isEditing = !!order
  const [hasInvalidParts, setHasInvalidParts] = useState(() => {
    if (!order) return false
    return order.parts.some((part) => {
      if (part.product === null) return true
      if (part.product.quantityStore <= 0) return false
      return part.qty > part.product.quantityStore
    })
  })
  const [hasOutOfStockParts, setHasOutOfStockParts] = useState(() => {
    if (!order) return false
    return order.parts.some(
      (part) => part.product !== null && part.product.quantityStore <= 0,
    )
  })

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<RepairOrderFormValues>({
    resolver: zodResolver(repairOrderSchema),
    defaultValues: {
      carNumber: order?.carNumber ?? "",
      name: order?.name ?? "",
      customer_phone: order?.phone ?? "",
      comment: order?.comment ?? "",
      isCompleted: order?.isCompleted ?? false,
      isOrdered: order?.isOrdered ?? false,
      parts:
        order?.parts.map((part) => ({
          productId: part.productId ?? null,
          title: part.title,
          qty: part.qty,
          price: PriceUtils.convertDecimalToNumber(part.price),
        })) ?? [],
    },
  })

  const isCompleted = watch("isCompleted")
  const isOrdered = watch("isOrdered")

  const handlePartsChange = useCallback(
    (parts: RepairOrderPartInput[]) => setValue("parts", parts),
    [setValue],
  )

  const handlePartsValidChange = useCallback(
    (isValid: boolean) => setHasInvalidParts(!isValid),
    [],
  )

  const handleOutOfStockChange = useCallback(
    (hasOutOfStock: boolean) => setHasOutOfStockParts(hasOutOfStock),
    [],
  )

  useEffect(() => {
    if (hasOutOfStockParts && isCompleted) {
      setValue("isCompleted", false)
    }
  }, [hasOutOfStockParts, isCompleted, setValue])

  function onSubmit(data: RepairOrderFormValues) {
    startTransition(async () => {
      const result = await runAdminAction(() =>
        isEditing ? updateRepairOrder(order.id, data) : createRepairOrder(data),
      )
      if (!result) return

      if (result.status === Status.ERROR) {
        toast.error(result.message)
        return
      }

      toast.success(result.message)
      router.push("/admin/repair-order")
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="rounded-lg border bg-white p-6">
        <FieldGroup>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Field data-invalid={!!errors.carNumber}>
              <FieldLabel htmlFor="carNumber">
                Номер машини <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="carNumber"
                placeholder="AA 1234 BB"
                aria-invalid={!!errors.carNumber}
                {...register("carNumber")}
              />
              <FieldError errors={errors.carNumber ? [{ message: errors.carNumber.message }] : []} />
            </Field>

            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="name">
                Клієнт <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="name"
                placeholder="Ім'я клієнта"
                aria-invalid={!!errors.name}
                {...register("name")}
                autoComplete="off"
              />
              <FieldError errors={errors.name ? [{ message: errors.name.message }] : []} />
            </Field>

            <Field data-invalid={!!errors.customer_phone}>
              <FieldLabel htmlFor="customer-phone">
                Контакти клієнта <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="customer_phone"
                placeholder="+380 XX XXX XX XX"
                aria-invalid={!!errors.customer_phone}
                autoComplete="off"
                {...register("customer_phone")}
              />
              <FieldError errors={errors.customer_phone ? [{ message: errors.customer_phone.message }] : []} />
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="comment">Коментарі</FieldLabel>
            <Textarea
              id="comment"
              placeholder="Додаткові нотатки або деталі..."
              rows={4}
              {...register("comment")}
            />
          </Field>

          <div className="flex flex-wrap items-start gap-6">
            <Field orientation="horizontal" className="items-center gap-3">
              <Checkbox
                id="isCompleted"
                checked={isCompleted}
                disabled={hasOutOfStockParts}
                onCheckedChange={(checked) =>
                  setValue("isCompleted", checked === true, { shouldValidate: true })
                }
              />
              <FieldContent>
                <FieldLabel
                  htmlFor="isCompleted"
                  className={cn(
                    "cursor-pointer",
                    hasOutOfStockParts && "cursor-not-allowed text-muted-foreground",
                  )}
                >
                  Виконано
                </FieldLabel>
                {hasOutOfStockParts && (
                  <p className="text-xs text-muted-foreground">
                    Неможливо позначити виконаним — деякі запчастини відсутні на складі
                  </p>
                )}
              </FieldContent>
            </Field>

            <Field orientation="horizontal" className="items-center gap-3">
              <Checkbox
                id="isOrdered"
                checked={isOrdered}
                onCheckedChange={(checked) =>
                  setValue("isOrdered", checked === true, { shouldValidate: true })
                }
              />
              <FieldContent>
                <FieldLabel htmlFor="isOrdered" className="cursor-pointer">
                  Замовлено
                </FieldLabel>
              </FieldContent>
            </Field>
          </div>
        </FieldGroup>

        <RepairOrderPartsField
          defaultParts={
            order?.parts.map((part) => ({
              productId: part.productId ?? null,
              title: part.title,
              qty: part.qty,
              quantityStore: part.product?.quantityStore,
              price: PriceUtils.convertDecimalToNumber(part.price),
              image: part.product?.images[0]?.url ?? null,
            })) ?? []
          }
          onChange={handlePartsChange}
          onValidChange={isEditing ? handlePartsValidChange : undefined}
          onOutOfStockChange={handleOutOfStockChange}
        />

        {isEditing && hasInvalidParts && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              Деякі запчастини неактуальні — виправте або видаліть їх перед збереженням.
            </span>
          </div>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/admin/repair-order")}
            disabled={isPending}
          >
            Скасувати
          </Button>
          <Button type="submit" disabled={isPending || (isEditing && hasInvalidParts)}>
            {isPending && <Loader2 className="animate-spin" />}
            {isPending ? "Збереження..." : "Зберегти"}
          </Button>
        </div>
      </div>
    </form>
  )
}
