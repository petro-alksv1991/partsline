'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import type React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { useUnsavedChangesWarning } from '@/hooks/use-unsaved-changes-warning';
import { runAdminAction } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';
import type { SchemeMarkerValues } from '@/validators/scheme.schema';
import { createScheme, updateScheme } from '@/actions/admin/scheme.action';
import { SelectCategory, type CategorySelectItem } from '@/components/admin/categories/SelectCategory';
import { SchemeCanvas } from './SchemeCanvas';
import { SchemeMarkerList } from './SchemeMarkerList';
import type { EditorMarker, EditorScheme, MarkerHandle, MarkerSide } from './types';

type Point = { x: number; y: number };

function toMarkerValues(markers: EditorMarker[]): SchemeMarkerValues[] {
  return markers.map((m) => ({
    labelX: m.labelX,
    labelY: m.labelY,
    pointX: m.pointX,
    pointY: m.pointY,
    side: m.side,
    crossCodes: m.crossCodes.map((code) => code.trim().replace(/\s+/g, ' ')).filter(Boolean),
  }));
}

async function uploadSchemeImage(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('folder', 'schemes');
  const res = await fetch('/api/upload', { method: 'POST', body: fd });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Помилка завантаження');
  return data.url as string;
}

async function deleteSchemeImageFile(url: string) {
  const res = await fetch('/api/upload', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: url }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Не вдалося видалити файл');
}

function deleteUnsavedImage(url: string) {
  deleteSchemeImageFile(url).catch(() => {});
}

function markerInList(markers: EditorMarker[], key: string | null | undefined) {
  if (!key) return null;
  return markers.some((marker) => marker.key === key) ? key : null;
}

function writeSelectedMarker(key: string | null) {
  const url = new URL(window.location.href);
  if (key) url.searchParams.set('marker', key);
  else url.searchParams.delete('marker');
  window.history.replaceState(window.history.state, '', url);
}

export function SchemeEditor({
  scheme,
  schemeCarId,
  categories,
  initialSelectedKey = null,
}: {
  scheme?: EditorScheme
  schemeCarId: number
  categories: CategorySelectItem[]
  initialSelectedKey?: string | null
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [categoryId, setCategoryId] = useState<number | undefined>(scheme?.categoryId ?? undefined);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState(scheme?.imageUrl ?? '');
  const [savedImageUrl, setSavedImageUrl] = useState(scheme?.imageUrl ?? '');
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fileToReplace, setFileToReplace] = useState<File | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const [markers, setMarkers] = useState<EditorMarker[]>(scheme?.markers ?? []);
  const [selectedKey, setSelectedKeyState] = useState<string | null>(() =>
    markerInList(scheme?.markers ?? [], initialSelectedKey),
  );

  function setSelectedKey(key: string | null) {
    setSelectedKeyState(key);
    writeSelectedMarker(key);
  }
  const [pendingLabel, setPendingLabel] = useState<Point | null>(null);
  const nextKey = useRef(0);

  const snapshot = JSON.stringify({
    imageUrl,
    categoryId: categoryId ?? null,
    markers: toMarkerValues(markers),
  });
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot);
  useUnsavedChangesWarning(snapshot !== savedSnapshot);

  useEffect(() => {
    if (!pendingLabel) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setPendingLabel(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingLabel]);

  async function upload(file: File) {
    setImageError(null);
    setUploading(true);
    try {
      const url = await uploadSchemeImage(file);
      if (imageUrl && imageUrl !== savedImageUrl) deleteUnsavedImage(imageUrl);
      setImageUrl(url);
      setMarkers([]);
      setSelectedKey(null);
      setPendingLabel(null);
    } catch (e) {
      setImageError(e instanceof Error ? e.message : 'Не вдалося завантажити файл');
    } finally {
      setUploading(false);
    }
  }

  async function removeImage() {
    if (!imageUrl) return;
    setImageError(null);
    setDeleting(true);
    try {
      await deleteSchemeImageFile(imageUrl);
      setImageUrl('');
      setMarkers([]);
      setSelectedKey(null);
      setPendingLabel(null);
      setConfirmDelete(false);
    } catch (e) {
      setImageError(e instanceof Error ? e.message : 'Не вдалося видалити файл');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (markers.length > 0) setFileToReplace(file);
    else upload(file);
  }

  function onCanvasClick(point: Point) {
    if (!pendingLabel) {
      setPendingLabel(point);
      setSelectedKey(null);
      return;
    }
    const key = `new-${nextKey.current++}`;
    setMarkers((prev) => [
      ...prev,
      {
        key,
        labelX: pendingLabel.x,
        labelY: pendingLabel.y,
        pointX: point.x,
        pointY: point.y,
        side: null,
        crossCodes: [''],
      },
    ]);
    setSelectedKey(key);
    setPendingLabel(null);
  }

  function updateMarker(key: string, change: (m: EditorMarker) => EditorMarker) {
    setMarkers((prev) => prev.map((m) => (m.key === key ? change(m) : m)));
  }

  function onMove(key: string, handle: MarkerHandle, p: Point) {
    updateMarker(key, (m) =>
      handle === 'label' ? { ...m, labelX: p.x, labelY: p.y } : { ...m, pointX: p.x, pointY: p.y },
    );
  }

  function onChangeSide(key: string, side: MarkerSide | null) {
    updateMarker(key, (m) => ({ ...m, side }));
  }

  function onChangeCode(key: string, index: number, code: string) {
    updateMarker(key, (m) => ({
      ...m,
      crossCodes: m.crossCodes.map((current, i) => (i === index ? code : current)),
    }));
  }

  function onAddCode(key: string) {
    updateMarker(key, (m) => ({ ...m, crossCodes: [...m.crossCodes, ''] }));
  }

  function onRemoveCode(key: string, index: number) {
    updateMarker(key, (m) => {
      const crossCodes = m.crossCodes.filter((_, i) => i !== index);
      return { ...m, crossCodes: crossCodes.length > 0 ? crossCodes : [''] };
    });
  }

  function onRemoveMarker(key: string) {
    setMarkers((prev) => prev.filter((m) => m.key !== key));
    setSelectedKey(null);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    let valid = true;
    if (!categoryId) {
      setCategoryError('Оберіть категорію');
      valid = false;
    }
    if (!imageUrl) {
      setImageError('Завантажте зображення');
      valid = false;
    }
    if (!valid || !categoryId) return;

    const values = { imageUrl, categoryId, markers: toMarkerValues(markers) };
    const submitted = snapshot;

    startTransition(async () => {
      const result = await runAdminAction(() =>
        scheme ? updateScheme(scheme.id, values) : createScheme(schemeCarId, values),
      );
      if (!result) return;

      if (result.status !== Status.SUCCESS) {
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      setSavedSnapshot(submitted);
      setSavedImageUrl(imageUrl);
      if (!scheme && 'data' in result) {
        router.push(`/admin/schemes/${(result.data as { id: number }).id}`);
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="flex flex-col gap-4 rounded-md border bg-white p-4">
        <Field data-invalid={categoryError ? true : undefined}>
          <FieldLabel>Категорія *</FieldLabel>
          <SelectCategory
            categories={categories}
            value={categoryId}
            allowRoot={false}
            invalid={Boolean(categoryError)}
            onValueChange={(id) => {
              setCategoryId(id);
              setCategoryError(null);
            }}
          />
          <FieldError>{categoryError}</FieldError>
        </Field>
        <Field data-invalid={imageError ? true : undefined}>
          <FieldLabel>Зображення *</FieldLabel>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={uploading || deleting}
              onClick={() => fileInput.current?.click()}
            >
              {uploading && <Spinner data-icon="inline-start" />}
              {imageUrl ? 'Замінити зображення' : 'Завантажити зображення'}
            </Button>
            {imageUrl && (
              <Button
                type="button"
                variant="destructive"
                disabled={uploading || deleting}
                onClick={() => setConfirmDelete(true)}
              >
                Видалити
              </Button>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={onFileChange}
            />
          </div>
          <FieldError>{imageError}</FieldError>
        </Field>
      </div>

      {imageUrl && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {pendingLabel
                ? 'Тепер клікніть на деталь, до якої веде лінія. Esc — скасувати.'
                : 'Клікніть, де стоятиме цифра, потім — на деталь. Цифру й кінець лінії можна перетягувати.'}
            </p>
            <SchemeCanvas
              imageUrl={imageUrl}
              markers={markers}
              selectedKey={selectedKey}
              pendingLabel={pendingLabel}
              onCanvasClick={onCanvasClick}
              onSelect={setSelectedKey}
              onMove={onMove}
            />
          </div>
          <aside className="space-y-2">
            <h2 className="font-medium">Маркери</h2>
            <SchemeMarkerList
              markers={markers}
              selectedKey={selectedKey}
              onSelect={setSelectedKey}
              onChangeSide={onChangeSide}
              onChangeCode={onChangeCode}
              onAddCode={onAddCode}
              onRemoveCode={onRemoveCode}
              onRemove={onRemoveMarker}
            />
          </aside>
        </div>
      )}

      <Button type="submit" size="lg" disabled={isPending || uploading || deleting}>
        {isPending && <Spinner data-icon="inline-start" />}
        Зберегти
      </Button>

      <ConfirmDialog
        open={fileToReplace !== null}
        onOpenChange={(open) => !open && setFileToReplace(null)}
        title="Замінити зображення?"
        description="Усі маркери на поточному зображенні буде видалено."
        confirmLabel="Замінити"
        onConfirm={() => {
          const file = fileToReplace;
          setFileToReplace(null);
          if (file) upload(file);
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Видалити зображення?"
        description={
          markers.length > 0
            ? 'Файл буде видалено зі сховища, а маркери на ньому зникнуть.'
            : 'Файл буде видалено зі сховища.'
        }
        confirmLabel="Видалити"
        pending={deleting}
        onConfirm={removeImage}
      />
    </form>
  );
}
