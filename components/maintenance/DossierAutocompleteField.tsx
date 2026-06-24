'use client';

import { useRef, useState } from 'react';
import { searchDossiersForAutocomplete } from '@/actions/admin/dossier.action';
import type { DossierAutocompleteItem } from '@/types/dossier.type';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox';

type DossierAutocompleteFieldProps = {
  id: string;
  field: 'carNumber' | 'phone';
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  invalid?: boolean;
  onSelectExisting: (dossierId: number) => void;
};

function formatDossierLabel(
  dossier: DossierAutocompleteItem,
  field: 'carNumber' | 'phone',
) {
  const brand = dossier.carBrand || '—';

  if (field === 'carNumber') {
    return `${dossier.carNumber} — ${brand} — ${dossier.phone}`;
  }

  return `${dossier.phone} — ${dossier.carNumber} — ${brand}`;
}

export function DossierAutocompleteField({
  id,
  field,
  value,
  onChange,
  onBlur,
  placeholder,
  invalid,
  onSelectExisting,
}: DossierAutocompleteFieldProps) {
  const [searchResults, setSearchResults] = useState<DossierAutocompleteItem[]>(
    [],
  );
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleInputValueChange(
    nextValue: string,
    { reason }: { reason: string },
  ) {
    if (reason === 'item-press') {
      setOpen(false);
      setSearchResults([]);
      return;
    }

    // Combobox clears input on blur/close when no item is selected — keep typed value.
    if (reason !== 'input-change') {
      return;
    }

    onChange(nextValue);

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!nextValue.trim()) {
      setSearchResults([]);
      setOpen(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      const results = await searchDossiersForAutocomplete(nextValue, field);
      setSearchResults(results);
      setOpen(true);
    }, 300);
  }

  function handleValueChange(dossier: DossierAutocompleteItem | null) {
    if (!dossier) return;

    onSelectExisting(dossier.id);
    setOpen(false);
    setSearchResults([]);
  }

  return (
    <Combobox
      items={searchResults}
      itemToStringValue={(dossier) =>
        field === 'carNumber' ? dossier.carNumber : dossier.phone
      }
      filter={null}
      open={open}
      onOpenChange={setOpen}
      inputValue={value}
      onInputValueChange={handleInputValueChange}
      onValueChange={handleValueChange}
      value={null}
      openOnInputClick={false}
    >
      <ComboboxInput
        id={id}
        placeholder={placeholder}
        showTrigger={false}
        className="w-full"
        aria-invalid={invalid || undefined}
        inputMode={field === 'phone' ? 'tel' : undefined}
        autoComplete="off"
        onBlur={onBlur}
      />
      <ComboboxContent>
        <ComboboxEmpty>Досьє не знайдено</ComboboxEmpty>
        <ComboboxList>
          {(dossier: DossierAutocompleteItem) => (
            <ComboboxItem key={dossier.id} value={dossier}>
              {formatDossierLabel(dossier, field)}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
