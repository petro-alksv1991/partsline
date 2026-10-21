'use client';

import { useRef } from 'react';
import type React from 'react';
import { cn } from '@/lib/utils';
import { markerHasCrossCode, type EditorMarker, type MarkerHandle } from './types';

type Point = { x: number; y: number };

type Props = {
  imageUrl: string;
  markers: EditorMarker[];
  selectedKey: string | null;
  pendingLabel: Point | null;
  onCanvasClick: (point: Point) => void;
  onSelect: (key: string) => void;
  onMove: (key: string, handle: MarkerHandle, point: Point) => void;
};

function clamp(value: number) {
  return Math.round(Math.min(100, Math.max(0, value)) * 100) / 100;
}

export function SchemeCanvas({
  imageUrl,
  markers,
  selectedKey,
  pendingLabel,
  onCanvasClick,
  onSelect,
  onMove,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ key: string; handle: MarkerHandle } | null>(null);

  function toPercent(e: { clientX: number; clientY: number }): Point {
    const rect = ref.current!.getBoundingClientRect();
    return {
      x: clamp(((e.clientX - rect.left) / rect.width) * 100),
      y: clamp(((e.clientY - rect.top) / rect.height) * 100),
    };
  }

  function startDrag(e: React.PointerEvent, key: string, handle: MarkerHandle) {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { key, handle };
    onSelect(key);
  }

  function moveDrag(e: React.PointerEvent) {
    if (!drag.current) return;
    onMove(drag.current.key, drag.current.handle, toPercent(e));
  }

  function endDrag(e: React.PointerEvent) {
    if (!drag.current) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    drag.current = null;
  }

  const handleProps = (key: string, handle: MarkerHandle) => ({
    onPointerDown: (e: React.PointerEvent) => startDrag(e, key, handle),
    onPointerMove: moveDrag,
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
  });

  return (
    <div
      ref={ref}
      className="relative cursor-crosshair select-none overflow-hidden rounded-md border bg-white"
      onClick={(e) => onCanvasClick(toPercent(e))}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imageUrl} alt="" draggable={false} className="block h-auto w-full" />

      <svg
        className="pointer-events-none absolute inset-0 size-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        {markers.map((m) => {
          const filled = markerHasCrossCode(m.crossCodes);
          return (
            <line
              key={m.key}
              x1={m.labelX}
              y1={m.labelY}
              x2={m.pointX}
              y2={m.pointY}
              vectorEffect="non-scaling-stroke"
              strokeWidth={m.key === selectedKey ? 2.5 : 1.5}
              strokeDasharray={filled ? undefined : '4 3'}
              className={filled ? 'stroke-red-600' : 'stroke-gray-500'}
            />
          );
        })}
      </svg>

      {markers.map((m, index) => {
        const selected = m.key === selectedKey;
        const empty = !markerHasCrossCode(m.crossCodes);
        return (
          <div key={m.key}>
            <span
              {...handleProps(m.key, 'point')}
              style={{ left: `${m.pointX}%`, top: `${m.pointY}%` }}
              className={cn(
                'absolute size-3 -translate-x-1/2 -translate-y-1/2 cursor-move touch-none rounded-full border-2 border-white',
                empty ? 'bg-gray-500' : 'bg-red-600',
                selected && 'ring-2 ring-blue-500',
              )}
            />
            <span
              {...handleProps(m.key, 'label')}
              style={{ left: `${m.labelX}%`, top: `${m.labelY}%` }}
              className={cn(
                'absolute flex size-7 -translate-x-1/2 -translate-y-1/2 cursor-move touch-none items-center justify-center rounded-full border-2 text-xs font-semibold',
                empty
                  ? 'border-dashed border-gray-500 bg-white text-gray-600'
                  : 'border-red-600 bg-red-600 text-white',
                selected && 'ring-2 ring-blue-500 ring-offset-1',
              )}
            >
              {index + 1}
            </span>
          </div>
        );
      })}

      {pendingLabel && (
        <span
          style={{ left: `${pendingLabel.x}%`, top: `${pendingLabel.y}%` }}
          className="pointer-events-none absolute flex size-7 -translate-x-1/2 -translate-y-1/2 animate-pulse items-center justify-center rounded-full border-2 border-dashed border-blue-500 bg-white text-xs font-semibold text-blue-600"
        >
          {markers.length + 1}
        </span>
      )}
    </div>
  );
}
