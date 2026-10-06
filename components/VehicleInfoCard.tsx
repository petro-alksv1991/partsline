'use client';

import { useState, useEffect } from 'react';
import {
  ArrowLeftRight,
  Barcode,
  Calendar,
  Car,
  CarFront,
  Check,
  ChevronDown,
  ChevronUp,
  CircleGauge,
  ClipboardList,
  Cog,
  Copy,
  Cylinder,
  Droplet,
  Droplets,
  Fuel,
  Settings2,
  type LucideIcon,
} from 'lucide-react';
import { useVehicle } from '@/context/VehicleContext';
import type { VehicleDetails } from '@/lib/tecdoc';
import { cn } from '@/lib/utils';
import { getVehicleBrandLogoUrl } from '@/lib/vehicle-brand-logo';
import type { FluidSpec } from '@prisma/client';

const ORANGE = '#FF6B00';

function BrandLogo({ mfrName }: { mfrName: string }) {
  const src = getVehicleBrandLogoUrl(mfrName);
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg bg-gray-50 px-2 text-center @min-[640px]:h-20 @min-[640px]:w-28">
        <span className="text-sm font-bold uppercase tracking-wide text-gray-700">{mfrName}</span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={mfrName}
      className="h-16 w-24 shrink-0 object-contain object-left @min-[640px]:h-20 @min-[640px]:w-28"
      onError={() => setFailed(true)}
    />
  );
}

function IdBox({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
}) {
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div
      className="flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2.5 @min-[480px]:gap-2.5 @min-[480px]:px-3.5"
      style={{ borderColor: ORANGE, backgroundColor: '#FFF6F0' }}
    >
      <Icon className="size-5 shrink-0" style={{ color: ORANGE }} strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <div
          className="text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: ORANGE }}
        >
          {label}
        </div>
        <div className="truncate text-[10px] font-bold leading-tight text-gray-900 @min-[640px]:text-sm">
          {value}
        </div>
      </div>
      <button
        type="button"
        onClick={copy}
        title="Copier"
        className="shrink-0 transition-opacity hover:opacity-70"
        style={{ color: ORANGE }}
      >
        {copied ? (
          <Check className="size-4" strokeWidth={2.5} />
        ) : (
          <Copy className="size-4" strokeWidth={2} />
        )}
      </button>
    </div>
  );
}

function InfoCell({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value?: string | number | null;
  icon: LucideIcon;
}) {
  if (value === null || value === undefined || value === '') return null;

  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <Icon className="mt-0.5 size-5 shrink-0" style={{ color: ORANGE }} strokeWidth={1.75} />
      <div className="min-w-0">
        <div className="text-[10px] font-medium text-gray-400 @min-[640px]:text-[11px]">{label}</div>
        <div className="text-[10px] font-semibold leading-tight text-gray-900 @min-[640px]:text-sm">{value}</div>
      </div>
    </div>
  );
}

interface VehicleInfoCardProps {
  naked?: boolean;
}

export default function VehicleInfoCard({ naked = false }: VehicleInfoCardProps) {
  const { selectedVehicle, clearVehicle } = useVehicle();
  const [details, setDetails] = useState<VehicleDetails | null>(null);
  const [fluids, setFluids] = useState<FluidSpec[] | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (!selectedVehicle) return;
    setDetails(null);
    setFluids(null);
    setExpanded(true);
    setLoadingDetails(true);
    fetch(`/api/vehicles/details?ktype=${selectedVehicle.kTypeNumber}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) {
          setDetails(d.details);
          setFluids(d.fluidSpecs || null);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingDetails(false));
  }, [selectedVehicle?.kTypeNumber]);

  if (!selectedVehicle) return null;

  const { carName, mfrName, plate, vin, kTypeNumber } = selectedVehicle;
  const brand = details?.mfrName || mfrName;
  const model = details?.vehicleModelSeriesName || carName;
  const motorisation = details?.description;

  const years = details?.constructionIntervalFrom
    ? `${details.constructionIntervalFrom} → ${details.constructionIntervalTo || '…'}`
    : null;
  const metaLine = [details?.bodyStyle, years].filter(Boolean).join(' | ');

  const oilFluid = fluids?.[0];
  const huileValue =
    oilFluid?.volumeFrom != null
      ? `${oilFluid.volumeFrom} L → ${oilFluid.volumeTo ?? oilFluid.volumeFrom} L`
      : null;
  const viscoValue = oilFluid?.viscosities?.length
    ? oilFluid.viscosities.slice(0, 2).join(' → ')
    : null;

  const inner = (
    <div className="@container">
    <div className="flex flex-col gap-4 px-4 py-4 @min-[640px]:px-5 @min-[640px]:py-5">
      <div className="flex flex-col gap-3 @min-[680px]:flex-row @min-[680px]:items-start @min-[680px]:justify-between">
        <div className="flex min-w-0 items-start gap-3 @min-[640px]:gap-4">
          <BrandLogo mfrName={brand} />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold leading-tight text-gray-900 @min-[640px]:text-xl">
                {model}
              </h2>
              {loadingDetails && (
                <div
                  className="size-4 shrink-0 animate-spin rounded-full border-2"
                  style={{ borderColor: ORANGE, borderTopColor: 'transparent' }}
                />
              )}
            </div>
            {motorisation && (
              <p className="mt-0.5 text-xs leading-snug text-gray-700 @min-[640px]:text-sm">{motorisation}</p>
            )}
            {metaLine && (
              <p className="mt-0.5 text-xs text-gray-500 @min-[640px]:text-sm">{metaLine}</p>
            )}
          </div>
        </div>

        <div className="flex @min-[680px]:shrink-0 @min-[680px]:justify-end">
          <button
            type="button"
            onClick={clearVehicle}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 text-xs font-medium transition-colors hover:bg-orange-50 @min-[640px]:px-3.5 @min-[640px]:text-sm"
            style={{ borderColor: ORANGE, color: ORANGE }}
          >
            <ArrowLeftRight className="size-4" strokeWidth={2} />
            Changer de véhicule
          </button>
        </div>
      </div>

      {(plate || vin) && (
        <div
          className={cn(
            'grid gap-2 @min-[480px]:gap-3',
            plate && vin ? 'grid-cols-2' : 'grid-cols-1 @min-[640px]:max-w-md',
          )}
        >
          {plate && <IdBox label="Plaque" value={plate} icon={CarFront} />}
          {vin && <IdBox label="VIN" value={vin} icon={Barcode} />}
        </div>
      )}

      <div className="flex flex-col gap-4 border-t border-gray-100 pt-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <ClipboardList className="size-5 shrink-0" style={{ color: ORANGE }} strokeWidth={1.75} />
            <h3 className="text-xs font-semibold text-gray-900 @min-[640px]:text-base">
              Caractéristiques techniques
            </h3>
          </div>
          <button
            type="button"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium transition-opacity hover:opacity-70 @min-[480px]:text-sm"
            style={{ color: ORANGE }}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? 'Masquer les détails' : 'Afficher les détails'}
            {expanded ? (
              <ChevronUp className="size-4" strokeWidth={2.5} />
            ) : (
              <ChevronDown className="size-4" strokeWidth={2.5} />
            )}
          </button>
        </div>

        {expanded && details && (
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 @min-[720px]:grid-cols-3 @min-[720px]:gap-x-6 @min-[1040px]:grid-cols-4">
            <InfoCell label="Marque" value={brand} icon={Settings2} />
            <InfoCell label="Modèle" value={model} icon={CarFront} />
            <InfoCell label="Motorisation" value={motorisation} icon={Cog} />
            <InfoCell label="Années" value={years} icon={Calendar} />
            <InfoCell
              label="Puissance"
              value={details.powerKw ? `${details.powerKw} kW / ${details.powerHp} ch` : null}
              icon={CircleGauge}
            />
            <InfoCell label="Cylindres" value={details.cylinders || null} icon={Cylinder} />
            <InfoCell label="Carburant" value={details.fuelType} icon={Fuel} />
            <InfoCell
              label="Cylindrée"
              value={details.cylinderCapacityCcm ? `${details.cylinderCapacityCcm} cm³` : null}
              icon={Cylinder}
            />
            <InfoCell label="Transmission" value={details.driveType} icon={Car} />
            <InfoCell label="Soupapes" value={details.valves || null} icon={Settings2} />
            <InfoCell label="Huile" value={huileValue} icon={Droplets} />
            <InfoCell label="Viscosité" value={viscoValue} icon={Droplet} />
            <InfoCell label="Code moteur" value={details.engineCode} icon={Cog} />
            <InfoCell
              label="Type TecDoc"
              value={kTypeNumber ? String(kTypeNumber) : null}
              icon={Barcode}
            />
            <InfoCell label="Carrosserie" value={details.bodyStyle} icon={Car} />
            <InfoCell label="Type moteur" value={details.engineType} icon={Fuel} />
          </div>
        )}

        {expanded && loadingDetails && !details && (
          <p className="text-xs text-gray-400 @min-[640px]:text-sm">Chargement des caractéristiques…</p>
        )}

        {expanded && !details && !loadingDetails && (
          <p className="text-xs text-gray-400 @min-[640px]:text-sm">Détails techniques indisponibles.</p>
        )}
      </div>
    </div>
    </div>
  );

  if (naked) {
    return <div className="bg-white">{inner}</div>;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      {inner}
    </div>
  );
}
