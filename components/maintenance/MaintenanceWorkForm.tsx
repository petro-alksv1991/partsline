"use client"

import { useCallback, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import {
  maintenanceWorkSchema,
  type MaintenanceWorkFormValues,
  type MaintenanceWorkItemInput,
} from "@/validators/maintenance-work.schema"
import {
  createMaintenance,
  updateMaintenance,
  type MaintenanceWithDossier,
} from "@/actions/admin/maintenance-work.action"
import type { MaintenanceCategoryOption } from "@/actions/admin/maintenance-category.action"
import { runAdminAction } from "@/utils/admin/admin-action.client"
import { Status } from "@/utils/common/status-action.utils"
import { DateTimeUtils } from "@/utils/common/date-time.utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { MaintenanceWorkItemsField } from "@/components/maintenance/MaintenanceWorkItemsField"

type MaintenanceWorkFormProps = {
  dossierId: number
  maintenance?: MaintenanceWithDossier
  categories: MaintenanceCategoryOption[]
}

function toWorkInputs(
  maintenance?: MaintenanceWithDossier,
): MaintenanceWorkItemInput[] {
  return (
    maintenance?.works.map((work) => ({
      description: work.description,
      images: work.images,
      categoryIds: work.categories.map((category) => category.id),
    })) ?? []
  )
}

export default function MaintenanceWorkForm({
  dossierId,
  maintenance,
  categories,
}: MaintenanceWorkFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const isEditing = !!maintenance
  const backLink = `/admin/maintenance`
  const performedAt = maintenance
    ? new Date(maintenance.performedAt)
    : new Date()

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<MaintenanceWorkFormValues>({
    resolver: zodResolver(maintenanceWorkSchema),
    defaultValues: {
      mileage: maintenance?.mileage ?? 0,
      works: toWorkInputs(maintenance),
    },
  })

  const worksValue = watch("works")
  const hasNoWorks = !worksValue || worksValue.length === 0

  const handleWorksChange = useCallback(
    (works: MaintenanceWorkItemInput[]) =>
      setValue("works", works, { shouldValidate: true }),
    [setValue],
  )

  function onSubmit(data: MaintenanceWorkFormValues) {
    startTransition(async () => {
      const result = await runAdminAction(() =>
        isEditing
          ? updateMaintenance(maintenance.id, data)
          : createMaintenance(dossierId, data),
      )
      if (!result) return

      if (result.status === Status.ERROR) {
        toast.error(result.message)
        return
      }

      toast.success(result.message)
      router.push(`${backLink}?expanded=${dossierId}`)
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="rounded-lg border bg-white p-6">
        <FieldGroup>
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel>Дата та час</FieldLabel>
              <Input
                readOnly
                tabIndex={-1}
                value={DateTimeUtils.formatDate(performedAt)}
                className="bg-muted/50 cursor-default"
              />
            </Field>

            <Field data-invalid={!!errors.mileage}>
              <FieldLabel htmlFor="mileage">
                Пробіг (км) <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="mileage"
                type="number"
                min={0}
                step={1}
                aria-invalid={!!errors.mileage}
                {...register("mileage", { valueAsNumber: true })}
              />
              <FieldError>{errors.mileage?.message}</FieldError>
            </Field>
          </div>

          <MaintenanceWorkItemsField
            defaultWorks={toWorkInputs(maintenance)}
            categories={categories}
            onChange={handleWorksChange}
            error={errors.works?.message}
          />
        </FieldGroup>

        <div className="mt-6 flex justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push(backLink)}
            disabled={isPending}
          >
            Скасувати
          </Button>
          <Button type="submit" disabled={isPending || hasNoWorks}>
            {isPending && <Loader2 className="animate-spin" />}
            {isPending ? "Збереження..." : "Зберегти"}
          </Button>
        </div>
      </div>
    </form>
  )
}
