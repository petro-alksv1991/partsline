"use client"

import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"

type TimePickerProps = {
  value?: string
  onChange?: (value: string) => void
  id?: string
  className?: string
  min?: string
  max?: string
  "aria-invalid"?: boolean
}

function TimePicker({
  value,
  onChange,
  id,
  className,
  min = "08:00",
  max = "20:00",
  "aria-invalid": ariaInvalid,
}: TimePickerProps) {
  return (
    <Input
      type="time"
      id={id}
      value={value}
      min={min}
      max={max}
      aria-invalid={ariaInvalid}
      onChange={(event) => {
        const nextValue = event.target.value
        onChange?.(nextValue ? nextValue.slice(0, 5) : "")
      }}
      className={cn(
        "appearance-none bg-background [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none",
        className
      )}
    />
  )
}

export { TimePicker }
