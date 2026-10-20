'use client';

import { cn } from '@/lib/utils';

export type CategorySchemeMarker = {
  number: number;
  labelX: number;
  labelY: number;
  pointX: number;
  pointY: number;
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

function SchemeFigure({
  scheme,
  selectedKey,
  onSelect,
}: {
  scheme: CategorySchemeData;
  selectedKey: string | null;
  onSelect: (key: string, codeNorms: string[]) => void;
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
          {scheme.markers.map((marker, index) => (
            <line
              key={`${marker.number}-${index}`}
              x1={marker.labelX}
              y1={marker.labelY}
              x2={marker.pointX}
              y2={marker.pointY}
              vectorEffect="non-scaling-stroke"
              strokeWidth={1.5}
              className="stroke-red-600"
            />
          ))}
        </svg>

        {scheme.markers.map((marker, index) => {
          const key = markerKey(scheme.id, marker, index);
          const selected = key === selectedKey;
          const select = () => onSelect(key, marker.codeNorms);
          return (
            <div key={key}>
              <button
                type="button"
                aria-label={`Marqueur ${marker.number}`}
                aria-pressed={selected}
                onClick={select}
                style={{ left: `${marker.pointX}%`, top: `${marker.pointY}%` }}
                className={cn(
                  'absolute z-10 size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border-2 border-white bg-red-600',
                  selected && 'ring-2 ring-orange-500 ring-offset-2',
                )}
              />
              <button
                type="button"
                aria-label={`Marqueur ${marker.number}`}
                aria-pressed={selected}
                onClick={select}
                style={{ left: `${marker.labelX}%`, top: `${marker.labelY}%` }}
                className={cn(
                  'absolute z-10 flex size-8 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 border-red-600 bg-red-600 text-sm font-semibold text-white',
                  selected && 'ring-2 ring-orange-500 ring-offset-2',
                )}
              >
                {marker.number}
              </button>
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
  className,
}: {
  schemes: CategorySchemeData[];
  selectedKey: string | null;
  onSelect: (key: string, codeNorms: string[]) => void;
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
          />
        ))}
      </div>
    </section>
  );
}
