"use client"

import * as React from "react"
import moment, { type Moment } from "moment"
import "moment/locale/uk"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

moment.locale("uk")

const CALENDAR_DAYS = 42

type CalendarProps = {
  mode?: "single"
  selected?: Date
  onSelect?: (date: Date | undefined) => void
  defaultMonth?: Date
  className?: string
  disabled?: (date: Date) => boolean
  locale?: string
}

function Calendar({
  mode = "single",
  selected,
  onSelect,
  defaultMonth,
  className,
  disabled,
  locale = "uk",
}: CalendarProps) {
  const [viewMonth, setViewMonth] = React.useState(() =>
    moment(selected ?? defaultMonth ?? new Date()).locale(locale)
  )

  React.useEffect(() => {
    if (selected) {
      setViewMonth(moment(selected).locale(locale))
    }
  }, [selected, locale])

  const weekdays = moment().locale(locale).localeData().weekdaysMin()
  const monthStart = viewMonth.clone().startOf("month")
  const gridStart = monthStart.clone().startOf("week")
  const days = Array.from({ length: CALENDAR_DAYS }, (_, index) =>
    gridStart.clone().add(index, "days")
  )
  const today = moment().startOf("day")

  function handleSelect(day: Moment) {
    if (mode === "single" && !disabled?.(day.toDate())) {
      onSelect?.(day.toDate())
    }
  }

  return (
    <div
      data-slot="calendar"
      className={cn(
        "group/calendar bg-background p-2 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(7)] in-data-[slot=popover-content]:bg-transparent",
        className
      )}
    >
      <div className="flex w-full flex-col gap-4">
        <div className="relative flex h-(--cell-size) items-center justify-between gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-(--cell-size) p-0 select-none"
            onClick={() =>
              setViewMonth((current) => current.clone().subtract(1, "month"))
            }
            aria-label="Попередній місяць"
          >
            <ChevronLeftIcon />
          </Button>
          <span className="text-sm font-medium capitalize select-none">
            {viewMonth.format("MMMM YYYY")}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-(--cell-size) p-0 select-none"
            onClick={() =>
              setViewMonth((current) => current.clone().add(1, "month"))
            }
            aria-label="Наступний місяць"
          >
            <ChevronRightIcon />
          </Button>
        </div>

        <div className="w-full">
          <div className="flex">
            {weekdays.map((weekday) => (
              <div
                key={weekday}
                className="flex-1 rounded-(--cell-radius) text-center text-[0.8rem] font-normal text-muted-foreground select-none"
              >
                {weekday}
              </div>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-7">
            {days.map((day) => {
              const isSelected =
                !!selected && moment(selected).isSame(day, "day")
              const isToday = day.isSame(today, "day")
              const isOutside = !day.isSame(viewMonth, "month")
              const isDisabled = disabled?.(day.toDate()) ?? false

              return (
                <div
                  key={day.format("YYYY-MM-DD")}
                  className="relative aspect-square rounded-(--cell-radius) p-0 text-center select-none"
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={isDisabled}
                    data-day={day.format("L")}
                    data-selected-single={isSelected}
                    onClick={() => handleSelect(day)}
                    className={cn(
                      "relative isolate z-10 flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 rounded-(--cell-radius) border-0 leading-none font-normal",
                      isToday &&
                        !isSelected &&
                        !isDisabled &&
                        "bg-muted text-foreground",
                      isSelected &&
                        "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
                      isOutside && "text-muted-foreground",
                      isDisabled && "cursor-not-allowed opacity-40"
                    )}
                  >
                    {day.date()}
                  </Button>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export { Calendar }
