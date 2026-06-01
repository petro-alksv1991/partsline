"use client"

import { useEffect, useState } from "react"
import { Plus, X } from "lucide-react"
import ImageUploader from "@/components/admin/ImageUploader"
import type { MaintenanceWorkItemInput } from "@/validators/maintenance-work.schema"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { generateUUID } from "@/utils/common/uuid.utils"

type WorkItem = {
  uid: string
  description: string
  images: string[]
}

type MaintenanceWorkItemsFieldProps = {
  defaultWorks?: MaintenanceWorkItemInput[]
  onChange: (works: MaintenanceWorkItemInput[]) => void
}

function createWorkItem(work?: MaintenanceWorkItemInput): WorkItem {
  return {
    uid: generateUUID(),
    description: work?.description ?? "",
    images: work?.images ?? [],
  }
}

export function MaintenanceWorkItemsField({
  defaultWorks = [],
  onChange,
}: MaintenanceWorkItemsFieldProps) {
  const [works, setWorks] = useState<WorkItem[]>(() =>
    defaultWorks.length > 0 ? defaultWorks.map(createWorkItem) : [createWorkItem()],
  )

  useEffect(() => {
    onChange(
      works.map(({ description, images }) => ({
        description,
        images,
      })),
    )
  }, [works, onChange])

  function updateDescription(uid: string, description: string) {
    setWorks((prev) =>
      prev.map((work) => (work.uid === uid ? { ...work, description } : work)),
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

  function removeImage(uid: string, index: number) {
    setWorks((prev) =>
      prev.map((work) =>
        work.uid === uid
          ? { ...work, images: work.images.filter((_, i) => i !== index) }
          : work,
      ),
    )
  }

  function addWork() {
    setWorks((prev) => [...prev, createWorkItem()])
  }

  function removeWork(uid: string) {
    setWorks((prev) => (prev.length <= 1 ? prev : prev.filter((work) => work.uid !== uid)))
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

            <div className="space-y-3">
              {work.images.map((image, imageIndex) => (
                <div key={`${work.uid}-${imageIndex}`} className="flex items-start gap-3">
                  <ImageUploader
                    label={`Зображення ${imageIndex + 1}`}
                    value={image}
                    folder="maintenance"
                    onChange={(url) => {
                      if (!url) removeImage(work.uid, imageIndex)
                    }}
                  />
                </div>
              ))}
              <ImageUploader
                label={work.images.length === 0 ? "Зображення" : "Додати зображення"}
                value={null}
                folder="maintenance"
                onChange={(url) => addImage(work.uid, url)}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
