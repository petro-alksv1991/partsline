"use client"

import { useTransition, useState, useEffect, useRef } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import type { RepairOrder } from "@prisma/client"
import { X } from "lucide-react"

import { repairOrderSchema, type RepairOrderFormValues } from "@/validators/repair-order.schema"
import { createRepairOrder, updateRepairOrder, searchProductsForRepairOrder } from "@/actions/admin/repair-order.actions"
import { Status } from "@/utils/common/status-action.utils"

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
}

type PartItem = {
  uid: string
  title: string
}

type RepairOrderFormProps = {
  order?: RepairOrder
}

function nextUid() {
  return `part-${Date.now()}`
}

export default function RepairOrderForm({ order }: RepairOrderFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const isEditing = !!order

  const [inputValue, setInputValue] = useState("")
  const [searchResults, setSearchResults] = useState<SearchProduct[]>([])
  const [open, setOpen] = useState(false)
  const [parts, setParts] = useState<PartItem[]>(() =>
    (order?.parts ?? []).map((p) => ({ uid: nextUid(), title: p }))
  )

  const debounceRef = useRef(null)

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
      phone: order?.phone ?? "",
      comment: order?.comment ?? "",
      isCompleted: order?.isCompleted ?? false,
      parts: order?.parts ?? [],
    },
  })

  const isCompleted = watch("isCompleted")

  useEffect(() => {
    setValue("parts", parts.map((p) => p.title))
  }, [parts, setValue])

  function handleInputValueChange(
    value: string,
    { reason }: { reason: string }
  ) {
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
      const mapped = results.map((r) => ({ id: r.id, title: r.title }))
      setSearchResults(mapped)
    }, 300)
  }

  function handleValueChange(product: SearchProduct | null) {
    if (!product) return
    setParts((prev) => [...prev, { uid: nextUid(), title: product.title }])
    setInputValue("")
    setOpen(false)
  }

  function removePart(uid: string) {
    setParts((prev) => prev.filter((p) => p.uid !== uid))
  }

  function onSubmit(data: RepairOrderFormValues) {
    startTransition(async () => {
      const result = isEditing
        ? await updateRepairOrder(order.id, data)
        : await createRepairOrder(data)

      if (result.status === Status.ERROR) {
        toast.error(result.message)
        return
      }

      toast.success(result.message)
      router.push("/admin/repair-order")
      router.refresh()
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="rounded-lg border bg-white p-6">
        <FieldGroup>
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
            />
            <FieldError errors={errors.name ? [{ message: errors.name.message }] : []} />
          </Field>

          <Field data-invalid={!!errors.phone}>
            <FieldLabel htmlFor="phone">
              Контакти клієнта <span className="text-destructive">*</span>
            </FieldLabel>
            <Input
              id="phone"
              placeholder="+380 XX XXX XX XX"
              aria-invalid={!!errors.phone}
              {...register("phone")}
            />
            <FieldError errors={errors.phone ? [{ message: errors.phone.message }] : []} />
          </Field>

          <Field>
            <FieldLabel htmlFor="comment">Коментарі</FieldLabel>
            <Textarea
              id="comment"
              placeholder="Додаткові нотатки або деталі..."
              rows={4}
              {...register("comment")}
            />
          </Field>

          <Field orientation="horizontal" className="items-center gap-3">
            <Checkbox
              id="isCompleted"
              checked={isCompleted}
              onCheckedChange={(checked) =>
                setValue("isCompleted", checked === true, { shouldValidate: true })
              }
            />
            <FieldContent>
              <FieldLabel htmlFor="isCompleted" className="cursor-pointer">
                Виконано
              </FieldLabel>
            </FieldContent>
          </Field>
        </FieldGroup>

        {/* Parts section */}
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

          {/* Parts table */}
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

        <div className="mt-6 flex justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/admin/repair-order")}
            disabled={isPending}
          >
            Скасувати
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Збереження..." : "Зберегти"}
          </Button>
        </div>
      </div>
    </form>
  )
}
