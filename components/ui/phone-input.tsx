"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

const PHONE_PREFIX = "+330"

function extractLocalPart(value: string): string {
  let v = value.trim()
  if (v.startsWith(PHONE_PREFIX)) {
    v = v.slice(PHONE_PREFIX.length)
  } else if (v.startsWith("+33")) {
    v = v.slice(3)
    if (v.startsWith("0")) v = v.slice(1)
  } else if (v.startsWith("0")) {
    v = v.slice(1)
  }
  return v.replace(/\D/g, "")
}

interface PhoneInputProps extends Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> {
  value?: string
  onChange?: (value: string) => void
}

const PhoneInput = React.forwardRef<HTMLInputElement, PhoneInputProps>(
  ({ value = "", onChange, className, ...props }, ref) => {
    const localPart = extractLocalPart(value)

    function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
      const digits = e.target.value.replace(/\D/g, "")
      onChange?.(digits ? PHONE_PREFIX + digits : "")
    }

    return (
      <div className="flex h-8">
        <span
          className="inline-flex items-center rounded-l-lg border border-r-0 border-input bg-input/30 px-2.5 text-sm text-muted-foreground select-none shrink-0 dark:bg-input/50"
          aria-hidden
        >
          +330
        </span>
        <input
          ref={ref}
          type="tel"
          inputMode="numeric"
          value={localPart}
          onChange={handleChange}
          data-slot="input"
          className={cn(
            "h-full w-full min-w-0 rounded-r-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
            className
          )}
          {...props}
        />
      </div>
    )
  }
)
PhoneInput.displayName = "PhoneInput"

export { PhoneInput, PHONE_PREFIX }
