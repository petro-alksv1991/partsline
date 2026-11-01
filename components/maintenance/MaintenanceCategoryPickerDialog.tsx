"use client"

import { useState, type ReactNode } from "react"
import { Tags } from "lucide-react"
import type { MaintenanceCategoryOption } from "@/actions/admin/maintenance-category.action"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { MaintenanceCategoryImage } from "@/components/maintenance/MaintenanceWorkCategoryList"

type MaintenanceCategoryPickerDialogProps = {
  categories: MaintenanceCategoryOption[]
  selectedIds: number[]
  onConfirm: (ids: number[]) => void
}

export function MaintenanceCategoryPickerDialog({
  categories,
  selectedIds,
  onConfirm,
}: MaintenanceCategoryPickerDialogProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Set<number>>(new Set())

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      const rootIds = new Set(categories.map((category) => category.id))
      setDraft(new Set(selectedIds.filter((id) => !rootIds.has(id))))
    }
    setOpen(nextOpen)
  }

  function toggle(id: number, checked: boolean) {
    setDraft((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function handleConfirm() {
    onConfirm([...draft])
    setOpen(false)
  }

  const renderNodes = (nodes: MaintenanceCategoryOption[], depth: number): ReactNode =>
    nodes.map((node) => (
      <li key={node.id}>
        {depth === 0 ? (
          <div className="flex items-center gap-3 px-2 py-1.5">
            <MaintenanceCategoryImage category={node} />
            <span className="font-medium">{node.name}</span>
          </div>
        ) : (
          <label
            className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
            style={{ paddingLeft: `${0.5 + depth * 1.5}rem` }}
          >
            <Checkbox
              checked={draft.has(node.id)}
              onCheckedChange={(checked) => toggle(node.id, checked)}
            />
            <MaintenanceCategoryImage category={node} />
            <span className="text-muted-foreground">{node.name}</span>
          </label>
        )}
        {node.children.length > 0 && <ul>{renderNodes(node.children, depth + 1)}</ul>}
      </li>
    ))

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => handleOpenChange(true)}>
        <Tags data-icon className="size-4" />
        Додати категорію
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Категорії роботи</DialogTitle>
          </DialogHeader>

          {categories.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">Поки немає категорій</p>
          ) : (
            <ul className="-mx-2 max-h-[60vh] overflow-y-auto">{renderNodes(categories, 0)}</ul>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Скасувати
            </Button>
            <Button type="button" onClick={handleConfirm}>
              Додати
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
