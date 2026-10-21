'use client';

import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';

export type CategorySchemeMarker = {
  number: number;
  labelX: number;
  labelY: number;
  pointX: number;
  pointY: number;
  crossCodes: string[];
  codeNorms: string[];
};

export type CategorySchemeData = {
  id: number;
  imageUrl: string;
  markers: CategorySchemeMarker[];
};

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
  return (
    <figure className="overflow-hidden rounded-2xl border bg-white">
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={scheme.imageUrl} alt="Schéma" draggable={false} className="block h-auto w-full" />

        <svg
          className="pointer-events-none absolute inset-0 size-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          {scheme.markers.map((marker, index) => {
            const selected = markerKey(scheme.id, marker, index) === selectedKey;
            return (
              <line
                key={`${marker.number}-${index}`}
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

        {scheme.markers.map((marker, index) => {
          const key = markerKey(scheme.id, marker, index);
          const selected = key === selectedKey;
          const crossCodes = marker.crossCodes ?? [];
          const choose = () => (selected ? onClear(key) : onSelect(key, markerCodeNorms(marker)));
          const labelClassName = cn(
            'absolute z-10 flex size-8 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 border-red-600 bg-red-600 text-sm font-semibold text-white',
            selected && 'ring-2 ring-orange-500 ring-offset-2',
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
                  'absolute z-10 size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border-2 border-white bg-red-600',
                  selected && 'ring-2 ring-orange-500 ring-offset-2',
                )}
              />
              {crossCodes.length > 0 ? (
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
                    aria-label={`Marqueur ${marker.number}`}
                    aria-pressed={selected}
                    style={labelStyle}
                    className={labelClassName}
                  >
                    {marker.number}
                  </PopoverTrigger>
                  <PopoverContent side="top" sideOffset={8} className="w-auto max-w-xs">
                    <PopoverHeader>
                      {crossCodes.map((code, codeIndex) => (
                        <PopoverTitle key={`${code}-${codeIndex}`}>{code}</PopoverTitle>
                      ))}
                    </PopoverHeader>
                  </PopoverContent>
                </Popover>
              ) : (
                <button
                  type="button"
                  data-scheme-marker=""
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
