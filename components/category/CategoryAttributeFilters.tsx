'use client';

import type { ReactNode } from 'react';
import type { CategoryAttributeFilter } from '@/lib/category-attribute-filters';
import { cn } from '@/lib/utils';

type CategoryAttributeFiltersProps = {
  filters: CategoryAttributeFilter[];
  selected: Set<string>;
  onToggle: (attributeSlug: string, termSlug: string) => void;
  className?: string;
};

export function attributeSelectionKey(attributeSlug: string, termSlug: string) {
  return `${attributeSlug}:${termSlug}`;
}

const ORANGE = '#FF6B00';

export function FilterSelect({
  label,
  open,
  onToggleOpen,
  onClear,
  selectedCount,
  children,
}: {
  label: string;
  open: boolean;
  onToggleOpen: () => void;
  onClear: () => void;
  selectedCount: number;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      <div
        className={`relative z-50 flex items-center rounded-xl border text-xs font-medium transition-colors ${
          selectedCount > 0
            ? 'bg-orange-50 text-[#FF6B00]'
            : 'border-gray-200 text-gray-600'
        }`}
        style={selectedCount > 0 ? { borderColor: ORANGE } : undefined}
      >
        <button
          type="button"
          onClick={onToggleOpen}
          className={`flex items-center gap-2 py-2 pl-3 ${selectedCount > 0 ? '' : 'pr-3 hover:bg-gray-50'} rounded-xl`}
        >
          {label}
          {selectedCount > 0 && (
            <span
              className="flex size-4 items-center justify-center rounded-full text-xs font-bold text-white"
              style={{ backgroundColor: ORANGE }}
            >
              {selectedCount}
            </span>
          )}
          <svg
            className={`size-3 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        {selectedCount > 0 && (
          <button
            type="button"
            aria-label={`Effacer ${label}`}
            onClick={onClear}
            className="mr-1.5 flex size-5 items-center justify-center rounded-full hover:bg-orange-100"
          >
            <svg className="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
      </div>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={onToggleOpen} />
          <div className="absolute right-0 top-full z-50 mt-1.5 max-h-60 min-w-45 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl">
            {children}
          </div>
        </>
      )}
    </div>
  );
}

export function MobileFilterSelect({
  label,
  open,
  onToggleOpen,
  onClear,
  selectedCount,
  children,
}: {
  label: string;
  open: boolean;
  onToggleOpen: () => void;
  onClear: () => void;
  selectedCount: number;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200">
      <div className="flex items-center bg-gray-50">
        <button
          type="button"
          onClick={onToggleOpen}
          className="flex min-w-0 flex-1 items-center justify-between px-4 py-3 text-sm font-semibold hover:bg-gray-100"
        >
          <span className="flex items-center gap-2">
            {label}
            {selectedCount > 0 && (
              <span
                className="rounded-full px-2 py-0.5 text-xs font-bold text-white"
                style={{ backgroundColor: ORANGE }}
              >
                {selectedCount}
              </span>
            )}
          </span>
          <svg
            className={`size-4 text-gray-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        {selectedCount > 0 && (
          <button
            type="button"
            aria-label={`Effacer ${label}`}
            onClick={onClear}
            className="mr-3 flex size-6 shrink-0 items-center justify-center rounded-full text-gray-500 hover:bg-gray-200 hover:text-gray-800"
          >
            <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
      </div>
      {open && <div className="max-h-52 divide-y divide-gray-100 overflow-y-auto">{children}</div>}
    </div>
  );
}

export function FilterSelectOption({
  checked,
  label,
  count,
  onChange,
}: {
  checked: boolean;
  label: string;
  count?: number;
  onChange: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors hover:bg-gray-50">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="size-4 cursor-pointer rounded accent-[#FF6B00]"
      />
      <span className="min-w-0 flex-1 text-sm text-gray-800">{label}</span>
      {count !== undefined && <span className="text-xs text-gray-400">{count}</span>}
    </label>
  );
}

export default function CategoryAttributeFilters({
  filters,
  selected,
  onToggle,
  className,
}: CategoryAttributeFiltersProps) {
  if (filters.length === 0) return null;

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {filters.map((filter) => (
        <fieldset key={filter.slug} className="rounded-xl border border-gray-200 p-3">
          <legend className="px-1 text-sm font-semibold text-gray-900">{filter.name}</legend>
          <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
            {filter.terms.map((term) => {
              const key = attributeSelectionKey(filter.slug, term.slug);
              const checked = selected.has(key);
              return (
                <label
                  key={term.slug}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 hover:bg-gray-50"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(filter.slug, term.slug)}
                    className="size-4 shrink-0 cursor-pointer rounded accent-[#FF6B00]"
                  />
                  <span className="min-w-0 flex-1 text-sm text-gray-800">{term.name}</span>
                  <span className="text-xs text-gray-400">{term.count}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
