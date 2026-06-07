"use client"

import { useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"

export const addressSchema = z.object({
  livr_pays: z.string().min(1, "Le pays est requis"),
  street: z.string().min(1, "La rue est requise"),
  house: z.string().min(1, "Le numéro de maison est requis"),
  livr_cp: z.string().min(1, "Le code postal est requis"),
  livr_ville: z.string().min(1, "La ville est requise"),
})

export type AddressFormValues = z.infer<typeof addressSchema>

export type AddressActionResult = {
  success?: boolean
  message?: string
}

type Props = {
  action: (data: AddressFormValues) => Promise<AddressActionResult>
  address: {
    country?: string | null
    street?: string | null
    house?: number | null
    zip?: string | null
    city?: string | null
  }
}

export function AddressForm({ action, address }: Props) {
  const [isPending, startTransition] = useTransition()

  const form = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      livr_pays: address.country ?? "",
      street: address.street ?? "",
      house: address.house != null ? String(address.house) : "",
      livr_cp: address.zip ?? "",
      livr_ville: address.city ?? "",
    },
  })

  const onSubmit = form.handleSubmit((data) => {
    startTransition(async () => {
      const result = await action(data)
      if (result.success) {
        toast.success("Adresse enregistrée avec succès.")
      }
    })
  })

  const { errors } = form.formState

  return (
    <Card className="max-w-lg">
      <CardHeader>
        <CardTitle>Adresse de livraison</CardTitle>
      </CardHeader>
      <form onSubmit={onSubmit}>
        <CardContent>
          <FieldGroup>
            <Field data-invalid={!!errors.livr_pays || undefined}>
              <FieldLabel htmlFor="livr_pays">
                Territoire <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="livr_pays"
                placeholder="France"
                autoComplete="off"
                aria-invalid={!!errors.livr_pays || undefined}
                {...form.register("livr_pays")}
              />
              <FieldError errors={errors.livr_pays ? [{ message: errors.livr_pays.message }] : undefined} />
            </Field>

            <Field data-invalid={!!errors.street || undefined}>
              <FieldLabel htmlFor="street">
                Rue <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="street"
                placeholder="Rue Gay-Lussac"
                autoComplete="off"
                aria-invalid={!!errors.street || undefined}
                {...form.register("street")}
              />
              <FieldError errors={errors.street ? [{ message: errors.street.message }] : undefined} />
            </Field>

            <Field data-invalid={!!errors.house || undefined}>
              <FieldLabel htmlFor="house">
                Numéro de maison <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="house"
                placeholder="17"
                autoComplete="off"
                aria-invalid={!!errors.house || undefined}
                {...form.register("house")}
              />
              <FieldError errors={errors.house ? [{ message: errors.house.message }] : undefined} />
            </Field>

            <Field data-invalid={!!errors.livr_cp || undefined}>
              <FieldLabel htmlFor="livr_cp">
                Code ZIP <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="livr_cp"
                placeholder="95500"
                autoComplete="off"
                aria-invalid={!!errors.livr_cp || undefined}
                {...form.register("livr_cp")}
              />
              <FieldError errors={errors.livr_cp ? [{ message: errors.livr_cp.message }] : undefined} />
            </Field>

            <Field data-invalid={!!errors.livr_ville || undefined}>
              <FieldLabel htmlFor="livr_ville">
                Localité <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="livr_ville"
                placeholder="Gonesse"
                autoComplete="off"
                aria-invalid={!!errors.livr_ville || undefined}
                {...form.register("livr_ville")}
              />
              <FieldError errors={errors.livr_ville ? [{ message: errors.livr_ville.message }] : undefined} />
            </Field>
          </FieldGroup>
        </CardContent>
        <CardFooter className="border-t-0 bg-transparent">
          <Button type="submit" disabled={isPending} className="min-w-32">
            {isPending && <Spinner data-icon="inline-start" />}
            Enregistrer
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
