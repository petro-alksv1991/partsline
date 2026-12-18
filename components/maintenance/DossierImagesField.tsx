'use client';

import { X } from 'lucide-react';
import ImageUploader from '@/components/admin/ImageUploader';
import { Button } from '@/components/ui/button';
import { MANUFACTURER_IMAGE_ACCEPT } from '@/lib/manufacturer-image-file';
import { DOSSIER_MAX_IMAGES } from '@/validators/dossier.schema';

type DossierImagesFieldProps = {
  value: string[];
  onAdd: (url: string) => void;
  onRemove: (url: string) => void;
  disabled?: boolean;
};

export function DossierImagesField({
  value,
  onAdd,
  onRemove,
  disabled,
}: DossierImagesFieldProps) {
  const canAdd = value.length < DOSSIER_MAX_IMAGES && !disabled;

  return (
    <div className="space-y-3">
      {canAdd && (
        <ImageUploader
          label="Зображення (JPG, JPEG, PNG)"
          value={null}
          folder="dossier"
          accept={MANUFACTURER_IMAGE_ACCEPT}
          onChange={(url) => url && onAdd(url)}
        />
      )}

      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((url) => (
            <div key={url} className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt="Зображення"
                className="h-20 w-20 rounded border object-cover"
              />
              <Button
                type="button"
                variant="destructive"
                size="icon-xs"
                className="absolute -top-1.5 -right-1.5 size-5 rounded-full shadow-sm"
                onClick={() => onRemove(url)}
                disabled={disabled}
                aria-label="Видалити зображення"
              >
                <X data-icon className="size-3" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
