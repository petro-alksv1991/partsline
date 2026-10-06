"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Lock, MapPin, Save, User } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

const profileTabs = [
  { href: "/account/vehicles", label: "Mes informations", icon: User },
  { href: "/account/address", label: "Adresse", icon: MapPin },
  { href: "/account/password", label: "Mot de passe", icon: Lock },
]

export function ProfileSection({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div className="flex w-full max-w-3xl flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Mon profil</h1>
        <p className="text-sm text-gray-500">
          Gérez vos informations personnelles et vos préférences.
        </p>
      </div>

      <nav className="grid grid-cols-3 gap-2 sm:gap-3">
        {profileTabs.map((tab) => {
          const active = pathname === tab.href
          const Icon = tab.icon

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "relative flex flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-4 text-center text-xs font-medium shadow-sm transition-colors sm:text-sm",
                active
                  ? "border-red-200 bg-red-50 text-brand-red"
                  : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
              )}
            >
              <Icon className="size-5" />
              <span className="leading-tight">{tab.label}</span>
              {active && (
                <span className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-brand-red" />
              )}
            </Link>
          )
        })}
      </nav>

      {children}
    </div>
  )
}

export function ProfileFormCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <Card className="gap-0 rounded-2xl border border-gray-200 py-0 shadow-sm ring-0">
      <CardHeader className="flex flex-row items-center gap-3 px-5 pt-5 pb-1">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-brand-red">
          <Icon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <CardTitle className="text-base font-semibold text-gray-900">{title}</CardTitle>
          <CardDescription className="text-xs text-gray-500">{description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="px-5 pt-4 pb-5">{children}</CardContent>
    </Card>
  )
}

export function ProfileIconInput({
  icon: Icon,
  className,
  ...props
}: React.ComponentProps<typeof InputGroupInput> & {
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <InputGroup className="h-11 rounded-xl bg-white shadow-none">
      <InputGroupAddon className="pl-3 text-muted-foreground">
        <Icon />
      </InputGroupAddon>
      <InputGroupInput className={cn("h-11 md:text-sm", className)} {...props} />
    </InputGroup>
  )
}

export function ProfileSaveButton({ pending }: { pending: boolean }) {
  return (
    <Button
      type="submit"
      disabled={pending}
      className="h-12 w-full rounded-xl bg-brand-red text-base font-medium text-white hover:bg-brand-red/90"
    >
      {pending ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" />}
      Enregistrer les modifications
    </Button>
  )
}
