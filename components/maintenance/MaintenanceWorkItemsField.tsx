"use client"

import { useEffect, useState } from "react"
import { Loader2, Plus, X } from "lucide-react"
import { toast } from "sonner"
import type { MaintenanceCategoryOption } from "@/actions/admin/maintenance-category.action"
import ImageUploader from "@/components/admin/ImageUploader"
import { CameraCapture } from "@/components/maintenance/CameraCapture"
import { MaintenanceCategoryPickerDialog } from "@/components/maintenance/MaintenanceCategoryPickerDialog"
import { MaintenanceWorkCategoryList } from "@/components/maintenance/MaintenanceWorkCategoryList"
import type { MaintenanceWorkItemInput } from "@/validators/maintenance-work.schema"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { generateUUID } from "@/utils/common/uuid.utils"

async function deleteImageFromServer(url: string) {
  const res = await fetch("/api/upload", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: url }),
  })
  const data = await res.json()
  if (!res.ok) {
    throw new Error(data?.error || "Не вдалося видалити файл")
  }
}

type WorkItem = {
  uid: string
  description: string
  images: string[]
  categoryIds: number[]
}

type MaintenanceWorkItemsFieldProps = {
  defaultWorks?: MaintenanceWorkItemInput[]
  categories: MaintenanceCategoryOption[]
  onChange: (works: MaintenanceWorkItemInput[]) => void
  error?: string
}

function createWorkItem(work?: MaintenanceWorkItemInput): WorkItem {
  return {
    uid: generateUUID(),
    description: work?.description ?? "",
    images: work?.images ?? [],
    categoryIds: work?.categoryIds ?? [],
  }
}

export function MaintenanceWorkItemsField({
  defaultWorks = [],
  categories,
  onChange,
  error,
}: MaintenanceWorkItemsFieldProps) {
  const [works, setWorks] = useState<WorkItem[]>(() =>
    defaultWorks.length > 0 ? defaultWorks.map(createWorkItem) : [createWorkItem()],
  )
  const [deletingImageKey, setDeletingImageKey] = useState<string | null>(null)

  useEffect(() => {
    onChange(
      works
        .filter(
          ({ description, categoryIds }) =>
            description.trim() !== "" || categoryIds.length > 0,
        )
        .map(({ description, images, categoryIds }) => ({
          description: description.trim(),
          images,
          categoryIds,
        })),
    )
  }, [works, onChange])

  function updateDescription(uid: string, description: string) {
    setWorks((prev) =>
      prev.map((work) => (work.uid === uid ? { ...work, description } : work)),
    )
  }

  function updateCategories(uid: string, categoryIds: number[]) {
    setWorks((prev) =>
      prev.map((work) => (work.uid === uid ? { ...work, categoryIds } : work)),
    )
  }

  function addImage(uid: string, url: string | null) {
    if (!url) return
    setWorks((prev) =>
      prev.map((work) =>
        work.uid === uid ? { ...work, images: [...work.images, url] } : work,
      ),
    )
  }

  async function removeImage(uid: string, index: number) {
    const work = works.find((item) => item.uid === uid)
    const imageUrl = work?.images[index]
    if (!imageUrl) return

    const deleteKey = `${uid}-${index}`
    setDeletingImageKey(deleteKey)

    try {
      await deleteImageFromServer(imageUrl)
      setWorks((prev) =>
        prev.map((item) =>
          item.uid === uid
            ? { ...item, images: item.images.filter((_, i) => i !== index) }
            : item,
        ),
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не вдалося видалити файл")
    } finally {
      setDeletingImageKey(null)
    }
  }

  function addWork() {
    setWorks((prev) => [...prev, createWorkItem()])
  }

  async function removeWork(uid: string) {
    const work = works.find((item) => item.uid === uid)
    if (!work || works.length <= 1) return

    try {
      await Promise.all(work.images.map((url) => deleteImageFromServer(url)))
      setWorks((prev) => prev.filter((item) => item.uid !== uid))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не вдалося видалити файли")
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Виконані роботи</p>
        <Button type="button" variant="outline" size="sm" onClick={addWork}>
          <Plus data-icon className="size-4" />
          Додати роботу
        </Button>
      </div>

      {error && (
        <p className="text-sm text-destructive">{error}</p>
      )}

      <div className="space-y-4">
          {works.map((work, index) => (
          <div key={work.uid} className="space-y-3 rounded-lg border bg-muted/20 p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-medium">Робота {index + 1}</p>
              {works.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => removeWork(work.uid)}
                  aria-label="Видалити роботу"
                >
                  <X data-icon className="size-4" />
                </Button>
              )}
            </div>

            <Textarea
              placeholder="Опишіть виконану роботу..."
              rows={4}
              value={work.description}
              onChange={(e) => updateDescription(work.uid, e.target.value)}
            />

            <MaintenanceCategoryPickerDialog
              categories={categories}
              selectedIds={work.categoryIds}
              onConfirm={(ids) => updateCategories(work.uid, ids)}
            />

            <MaintenanceWorkCategoryList
              categories={categories}
              selectedIds={work.categoryIds}
            />

            <div className="space-y-3">
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <ImageUploader
                    label={work.images.length === 0 ? "Зображення" : "Додати зображення"}
                    value={null}
                    folder="maintenance"
                    onChange={(url) => addImage(work.uid, url)}
                  />
                </div>
                <CameraCapture
                  folder="maintenance"
                  onCapture={(url) => addImage(work.uid, url)}
                />
              </div>

              {work.images.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {work.images.map((image, imageIndex) => {
                    const deleteKey = `${work.uid}-${imageIndex}`
                    const isDeleting = deletingImageKey === deleteKey

                    return (
                      <div
                        key={deleteKey}
                        className="relative shrink-0"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={image}
                          alt={`Зображення ${imageIndex + 1}`}
                          className="h-20 w-20 rounded border object-cover"
                        />
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon-xs"
                          className="absolute -top-1.5 -right-1.5 size-5 rounded-full shadow-sm"
                          onClick={() => removeImage(work.uid, imageIndex)}
                          disabled={isDeleting}
                          aria-label={`Видалити зображення ${imageIndex + 1}`}
                        >
                          {isDeleting ? (
                            <Loader2 data-icon className="size-3 animate-spin" />
                          ) : (
                            <X data-icon className="size-3" />
                          )}
                        </Button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
