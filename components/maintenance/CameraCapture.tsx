"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Camera, Loader2, RotateCcw } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type CameraCaptureProps = {
  folder?: string
  onCapture: (url: string) => void
}

export function CameraCapture({ folder, onCapture }: CameraCaptureProps) {
  const [open, setOpen] = useState(false)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [capturedImage, setCapturedImage] = useState<string | null>(null)
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null)
  const [uploading, setUploading] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const stopCamera = useCallback((mediaStream: MediaStream | null) => {
    mediaStream?.getTracks().forEach((track) => track.stop())
  }, [])

  const startCamera = useCallback(async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      })
      setStream(mediaStream)
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream
      }
    } catch {
      toast.error("Не вдалося отримати доступ до камери")
    }
  }, [])

  useEffect(() => {
    if (open && !capturedImage) {
      startCamera()
    }
  }, [open, capturedImage, startCamera])

  useEffect(() => {
    return () => {
      stopCamera(stream)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream])

  async function handleOpen() {
    try {
      const result = await navigator.permissions.query({ name: "camera" as PermissionName })
      if (result.state === "denied") {
        toast.error("Доступ до камери заборонено. Дозвольте доступ у налаштуваннях браузера.")
        return
      }
    } catch {
      // браузер не підтримує Permissions API — продовжуємо без перевірки
    }
    setCapturedImage(null)
    setCapturedBlob(null)
    setOpen(true)
  }

  function handleClose() {
    stopCamera(stream)
    setStream(null)
    setCapturedImage(null)
    setCapturedBlob(null)
    setOpen(false)
  }

  function capturePhoto() {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return

    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    ctx.drawImage(video, 0, 0)
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92)
    setCapturedImage(dataUrl)

    canvas.toBlob(
      (blob) => {
        if (blob) setCapturedBlob(blob)
      },
      "image/jpeg",
      0.92,
    )

    stopCamera(stream)
    setStream(null)
  }

  function retakePhoto() {
    setCapturedImage(null)
    setCapturedBlob(null)
  }

  async function uploadPhoto() {
    if (!capturedBlob) return
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append("file", capturedBlob, `photo-${Date.now()}.jpg`)
      if (folder) fd.append("folder", folder)
      const res = await fetch("/api/upload", { method: "POST", body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || "Помилка завантаження")
      onCapture(data.url as string)
      handleClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не вдалося завантажити фото")
    } finally {
      setUploading(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={handleOpen}
        aria-label="Зробити фото з камери"
        title="Зробити фото з камери"
      >
        <Camera className="size-4" />
      </Button>

      <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose() }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Зробити фото</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {capturedImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={capturedImage}
                alt="Зроблене фото"
                className="w-full rounded-lg object-contain max-h-80"
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full rounded-lg bg-black aspect-video object-contain"
              />
            )}

            <canvas ref={canvasRef} className="hidden" />

            <div className="flex justify-end gap-2">
              {capturedImage ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={retakePhoto}
                    disabled={uploading}
                  >
                    <RotateCcw className="size-4" />
                    Перезняти
                  </Button>
                  <Button type="button" onClick={uploadPhoto} disabled={uploading}>
                    {uploading && <Loader2 className="size-4 animate-spin" />}
                    {uploading ? "Завантаження..." : "Використати фото"}
                  </Button>
                </>
              ) : (
                <Button type="button" onClick={capturePhoto} disabled={!stream}>
                  <Camera className="size-4" />
                  Зробити фото
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
