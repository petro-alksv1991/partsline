"use client"

import { useState, useEffect } from "react"
import { Input } from "@/components/ui/input"

type QuantityInputProps = {
  value: number
  max: number
  onChange: (value: number) => void
}

export function QuantityInput({ value, max, onChange }: QuantityInputProps) {
  const [inputVal, setInputVal] = useState(String(value))

  useEffect(() => {
    setInputVal(String(value))
  }, [value])

  function handleBlur() {
    const parsed = parseInt(inputVal) || 1
    const clamped = Math.min(Math.max(1, parsed), max)
    onChange(clamped)
    setInputVal(String(clamped))
  }

  return (
    <Input
      type="number"
      min={1}
      max={max}
      value={inputVal}
      onChange={(e) => setInputVal(e.target.value)}
      onBlur={handleBlur}
      className="h-7 w-12 px-1 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
    />
  )
}
