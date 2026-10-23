'use client';

import { useRef, useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';
import CopySkuButton from '@/components/product/CopySkuButton';
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';

export type CategorySchemeMarkerSide = 'L' | 'R';

export type CategorySchemeMarker = {
  number: number;
  labelX: number;
  labelY: number;
  pointX: number;
  pointY: number;
  side: CategorySchemeMarkerSide | null;
  crossCodes: string[];
  codeNorms: string[];
};

const SIDE_LABEL: Record<CategorySchemeMarkerSide, string> = {
  L: 'Côté gauche',
  R: 'Côté droit',
};

function markerSideLabel(side: CategorySchemeMarkerSide | null | undefined) {
  if (side !== 'L' && side !== 'R') return null;
  return SIDE_LABEL[side];
}

export type CategorySchemeData = {
  id: number;
  imageUrl: string;
  markers: CategorySchemeMarker[];
};

const DESKTOP_QUERY = '(min-width: 768px)';

function subscribeDesktop(callback: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function useIsDesktop() {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true,
  );
}

function markerKey(schemeId: number, marker: CategorySchemeMarker, index: number) {
  return `${schemeId}-${marker.number}-${index}`;
}

function markerCodeNorms(marker: CategorySchemeMarker) {
  return marker.codeNorms.map((code) => code.trim()).filter(Boolean);
}

function isSchemeMarkerTarget(event: Event) {
  return event.target instanceof Element && Boolean(event.target.closest('[data-scheme-marker]'));
}

function SchemeFigure({
  scheme,
  selectedKey,
  onSelect,
  onClear,
}: {
  scheme: CategorySchemeData;
  selectedKey: string | null;
  onSelect: (key: string, codeNorms: string[]) => void;
  onClear: (key: string) => void;
}) {
  const isDesktop = useIsDesktop();
  const viewportRef = useRef<HTMLDivElement>(null);

  const entries = scheme.markers.map((marker, index) => ({
    marker,
    key: markerKey(scheme.id, marker, index),
  }));
  const selectedEntry = entries.find((entry) => entry.key === selectedKey);

  const chips = [...entries]
    .sort((a, b) => a.marker.number - b.marker.number)
    .filter((entry, index, list) => index === 0 || list[index - 1].marker.number !== entry.marker.number);

  function revealMarker(key: string) {
    requestAnimationFrame(() => {
      viewportRef.current
        ?.querySelector<HTMLElement>(`[data-marker-label="${key}"]`)
        ?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    });
  }

  function chooseFromList(key: string, marker: CategorySchemeMarker) {
    if (selectedEntry?.marker.number === marker.number) {
      onClear(selectedEntry.key);
      return;
    }
    onSelect(key, markerCodeNorms(marker));
    revealMarker(key);
  }

  return (
    <figure className="-mx-4 overflow-hidden border-y bg-white md:mx-0 md:rounded-2xl md:border">
      <div className="relative">
        <div
          ref={viewportRef}
          className="overflow-x-auto overflow-y-hidden md:overflow-visible"
        >
          <div className="relative w-[200%] md:w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={scheme.imageUrl} alt="Schéma" draggable={false} className="block h-auto w-full" />

            <svg
              className="pointer-events-none absolute inset-0 size-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              {entries.map(({ marker, key }) => {
                const selected = key === selectedKey;
                return (
                  <line
                    key={key}
                    x1={marker.labelX}
                    y1={marker.labelY}
                    x2={marker.pointX}
                    y2={marker.pointY}
                    vectorEffect="non-scaling-stroke"
                    strokeWidth={selected ? 2.5 : 1.5}
                    className={selected ? 'stroke-orange-500' : 'stroke-red-600'}
                  />
                );
              })}
            </svg>

            {entries.map(({ marker, key }) => {
              const selected = key === selectedKey;
              const crossCodes = marker.crossCodes ?? [];
              const sideLabel = markerSideLabel(marker.side);
              const choose = () => (selected ? onClear(key) : onSelect(key, markerCodeNorms(marker)));
              const labelClassName = cn(
                'absolute z-10 flex size-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 border-red-600 bg-red-600 text-xs font-semibold text-white md:size-8 md:text-sm',
                selected && 'z-20 border-orange-500 bg-orange-500 ring-2 ring-orange-500 ring-offset-1 md:border-red-600 md:bg-red-600 md:ring-offset-2',
              );
              const labelStyle = { left: `${marker.labelX}%`, top: `${marker.labelY}%` };
              return (
                <div key={key}>
                  <button
                    type="button"
                    data-scheme-marker=""
                    aria-label={`Marqueur ${marker.number}`}
                    aria-pressed={selected}
                    onClick={choose}
                    style={{ left: `${marker.pointX}%`, top: `${marker.pointY}%` }}
                    className={cn(
                      'absolute z-10 size-2.5 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border-2 border-white bg-red-600 md:size-3.5',
                      selected && 'z-20 ring-2 ring-orange-500 ring-offset-1 md:ring-offset-2',
                    )}
                  />
                  {crossCodes.length > 0 && isDesktop ? (
                    <Popover
                      open={selected}
                      onOpenChange={(open, details) => {
                        if (
                          !open &&
                          (details.reason === 'outside-press' || details.reason === 'focus-out') &&
                          isSchemeMarkerTarget(details.event)
                        ) {
                          details.cancel();
                          return;
                        }
                        if (open) onSelect(key, markerCodeNorms(marker));
                        else onClear(key);
                      }}
                    >
                      <PopoverTrigger
                        type="button"
                        data-scheme-marker=""
                        data-marker-label={key}
                        aria-label={`Marqueur ${marker.number}`}
                        aria-pressed={selected}
                        style={labelStyle}
                        className={labelClassName}
                      >
                        {marker.number}
                      </PopoverTrigger>
                      <PopoverContent side="top" sideOffset={8} className="w-auto max-w-xs">
                        <PopoverHeader>
                          {sideLabel && (
                            <PopoverDescription className="font-medium text-foreground">
                              {sideLabel}
                            </PopoverDescription>
                          )}
                          {crossCodes.map((code, codeIndex) => (
                            <div key={`${code}-${codeIndex}`} className="flex items-center justify-between gap-2">
                              <PopoverTitle className="min-w-0 break-all">{code}</PopoverTitle>
                              <CopySkuButton value={code} />
                            </div>
                          ))}
                        </PopoverHeader>
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <button
                      type="button"
                      data-scheme-marker=""
                      data-marker-label={key}
                      aria-label={`Marqueur ${marker.number}`}
                      aria-pressed={selected}
                      onClick={choose}
                      style={labelStyle}
                      className={labelClassName}
                    >
                      {marker.number}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {chips.length > 0 && (
        <figcaption className="space-y-3 border-t p-3 md:hidden">
          <p className="text-xs text-gray-500">Touchez un numéro pour filtrer les pièces :</p>
          <div className="flex flex-wrap gap-2">
            {chips.map(({ marker, key }) => {
              const selected = selectedEntry?.marker.number === marker.number;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => chooseFromList(key, marker)}
                  className={cn(
                    'flex size-10 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors active:scale-95',
                    selected
                      ? 'border-orange-500 bg-orange-500 text-white'
                      : 'border-red-600 bg-white text-red-600',
                  )}
                >
                  {marker.number}
                </button>
              );
            })}
          </div>
          {selectedEntry && (selectedEntry.marker.crossCodes ?? []).length > 0 && (
            <div className="rounded-lg bg-orange-50 px-3 py-2 text-sm ring-1 ring-orange-200">
              {markerSideLabel(selectedEntry.marker.side) && (
                <p className="font-medium text-gray-900">
                  {markerSideLabel(selectedEntry.marker.side)}
                </p>
              )}
              <p className="mb-1 text-xs text-gray-500">Marqueur {selectedEntry.marker.number}</p>
              <ul className="flex flex-col gap-0.5 font-medium text-gray-900">
                {selectedEntry.marker.crossCodes.map((code, codeIndex) => (
                  <li key={`${code}-${codeIndex}`} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-all">{code}</span>
                    <CopySkuButton value={code} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </figcaption>
      )}
    </figure>
  );
}

export default function CategoryScheme({
  schemes,
  selectedKey,
  onSelect,
  onClear,
  className,
}: {
  schemes: CategorySchemeData[];
  selectedKey: string | null;
  onSelect: (key: string, codeNorms: string[]) => void;
  onClear: (key: string) => void;
  className?: string;
}) {
  if (schemes.length === 0) return null;

  return (
    <section className={cn(className)}>
      <h3 className="text-base font-semibold">Schéma</h3>
      <div className="mt-3 space-y-4">
        {schemes.map((scheme) => (
          <SchemeFigure
            key={scheme.id}
            scheme={scheme}
            selectedKey={selectedKey}
            onSelect={onSelect}
            onClear={onClear}
          />
        ))}
      </div>
    </section>
  );
}
