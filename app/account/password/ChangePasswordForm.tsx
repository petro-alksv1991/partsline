"use client"

import { useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import { Lock, LockKeyhole } from "lucide-react"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  ProfileFormCard,
  ProfileIconInput,
  ProfileSaveButton,
} from "@/components/account/profile-section"
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate"

applyGoogleTranslateFix()

const passwordSchema = z
  .object({
    password: z.string().min(1, "Mot de passe requis"),
    confirmPassword: z.string().min(1, "Confirmation du mot de passe requis"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmPassword"],
  })

export type PasswordFormValues = z.infer<typeof passwordSchema>

export type PasswordActionResult = {
  success?: boolean
  message?: string
}

type Props = {
  action: (data: PasswordFormValues) => Promise<PasswordActionResult>
}

export default function ChangePasswordForm({ action }: Props) {
  const [isPending, startTransition] = useTransition()

  const form = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  })

  const onSubmit = form.handleSubmit((data) => {
    startTransition(async () => {
      const result = await action(data)
      if (result.success) {
        form.reset()
        toast.success(result.message ?? "Mot de passe mis à jour avec succès")
      } else if (result.message) {
        toast.error(result.message)
      }
    })
  })

  const { errors } = form.formState

  return (
    <ProfileFormCard
      icon={Lock}
      title="Mot de passe"
      description="Choisissez un nouveau mot de passe"
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        <FieldGroup>
          <Field data-invalid={!!errors.password || undefined}>
            <FieldLabel htmlFor="account-new-password">
              Nouveau mot de passe <span className="text-destructive">*</span>
            </FieldLabel>
            <ProfileIconInput
              id="account-new-password"
              type="password"
              icon={Lock}
              autoComplete="new-password"
              aria-invalid={!!errors.password || undefined}
              {...form.register("password")}
            />
            <FieldError errors={errors.password ? [{ message: errors.password.message }] : undefined} />
          </Field>

          <Field data-invalid={!!errors.confirmPassword || undefined}>
            <FieldLabel htmlFor="account-confirm-new-password">
              Confirmer le mot de passe <span className="text-destructive">*</span>
            </FieldLabel>
            <ProfileIconInput
              id="account-confirm-new-password"
              type="password"
              icon={LockKeyhole}
              autoComplete="new-password"
              aria-invalid={!!errors.confirmPassword || undefined}
              {...form.register("confirmPassword")}
            />
            <FieldError
              errors={errors.confirmPassword ? [{ message: errors.confirmPassword.message }] : undefined}
            />
          </Field>
        </FieldGroup>

        <ProfileSaveButton pending={isPending} />
      </form>
    </ProfileFormCard>
  )
}
