"use client"

import { useTransition, useEffect } from "react"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PhoneInput } from "@/components/ui/phone-input"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"

export const profileSchema = z.object({
  customer_email: z.string().min(1, "L'email est requis").email("Email invalide"),
  customer_phone: z
    .string()
    .min(1, "Le numéro de contact est requis")
    .regex(/^\+33[0-9]{9}$/, "Format invalide (ex: +33xxxxxxxxx)"),
  customer_first_name: z.string().optional(),
  customer_last_name: z.string().optional(),
  companyName: z.string().optional(),
  vatNumber: z.string().optional(),
})

export type ProfileFormValues = z.infer<typeof profileSchema>

export type ProfileActionResult = {
  success?: boolean
  message?: string
}

type Props = {
  action: (data: ProfileFormValues) => Promise<ProfileActionResult>
  user: {
    email?: string | null
    phone?: string | null
    firstName?: string | null
    lastName?: string | null
    companyName?: string | null
    vatNumber?: string | null
  }
}

export function VehiclesForm({ action, user }: Props) {
  const [isPending, startTransition] = useTransition()

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      customer_email: user.email ?? "",
      customer_phone: user.phone ?? "",
      customer_first_name: user.firstName ?? "",
      customer_last_name: user.lastName ?? "",
      companyName: user.companyName ?? "",
      vatNumber: user.vatNumber ?? "",
    },
  })

  const onSubmit = form.handleSubmit((data) => {
    startTransition(async () => {
      const result = await action(data)
      if (result.success) {
        toast.success("Données enregistrées avec succès.")
      }
    })
  })

  const { errors } = form.formState

  return (
    <Card className="max-w-lg">
      <CardHeader>
        <CardTitle>Mes informations</CardTitle>
      </CardHeader>
      <form onSubmit={onSubmit}>
        <CardContent>
          <FieldGroup>
            <Field data-invalid={!!errors.customer_email || undefined}>
              <FieldLabel htmlFor="customer_email">
                Adresse de messagerie <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="customer_email"
                type="email"
                placeholder="exemple@domaine.fr"
                autoComplete="off"
                aria-invalid={!!errors.customer_email || undefined}
                {...form.register("customer_email")}
              />
              <FieldError errors={errors.customer_email ? [{ message: errors.customer_email.message }] : undefined} />
            </Field>

            <Field data-invalid={!!errors.customer_phone || undefined}>
              <FieldLabel htmlFor="customer_phone">
                Numéro de contact <span className="text-destructive">*</span>
              </FieldLabel>
              <Controller
                control={form.control}
                name="customer_phone"
                render={({ field }) => (
                  <PhoneInput
                    id="customer_phone"
                    placeholder="xxxxxxxxx"
                    autoComplete="off"
                    aria-invalid={!!errors.customer_phone || undefined}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
              <FieldError errors={errors.customer_phone ? [{ message: errors.customer_phone.message }] : undefined} />
            </Field>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <Field data-invalid={!!errors.customer_first_name || undefined}>
                <FieldLabel htmlFor="customer_first_name">Prénom du titulaire</FieldLabel>
                <Input
                  id="customer_first_name"
                  autoComplete="off"
                  aria-invalid={!!errors.customer_first_name || undefined}
                  {...form.register("customer_first_name")}
                />
                <FieldError errors={errors.customer_first_name ? [{ message: errors.customer_first_name.message }] : undefined} />
              </Field>

              <Field data-invalid={!!errors.customer_last_name || undefined}>
                <FieldLabel htmlFor="customer_last_name">Nom de famille</FieldLabel>
                <Input
                  id="customer_last_name"
                  autoComplete="off"
                  aria-invalid={!!errors.customer_last_name || undefined}
                  {...form.register("customer_last_name")}
                />
                <FieldError errors={errors.customer_last_name ? [{ message: errors.customer_last_name.message }] : undefined} />
              </Field>
            </div>

            <Field data-invalid={!!errors.companyName || undefined}>
              <FieldLabel htmlFor="companyName">Nom de la compagnie</FieldLabel>
              <Input
                id="companyName"
                placeholder="AUTO CLUB FR"
                autoComplete="off"
                aria-invalid={!!errors.companyName || undefined}
                {...form.register("companyName")}
              />
              <FieldError errors={errors.companyName ? [{ message: errors.companyName.message }] : undefined} />
            </Field>

            <Field data-invalid={!!errors.vatNumber || undefined}>
              <FieldLabel htmlFor="vatNumber">N° TVA intracommunautaire</FieldLabel>
              <Input
                id="vatNumber"
                placeholder="FR75928902188"
                autoComplete="off"
                aria-invalid={!!errors.vatNumber || undefined}
                {...form.register("vatNumber")}
              />
              <FieldError errors={errors.vatNumber ? [{ message: errors.vatNumber.message }] : undefined} />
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
