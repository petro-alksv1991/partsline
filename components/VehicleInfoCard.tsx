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
import { getVehicleBrandLogoUrl } from '@/lib/vehicle-brand-logo';
import type { FluidSpec } from '@prisma/client';

const ORANGE = '#FF6B00';

function BrandLogo({ mfrName }: { mfrName: string }) {
  const src = getVehicleBrandLogoUrl(mfrName);
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="flex h-20 w-28 shrink-0 items-center justify-center rounded-lg bg-gray-50 px-2 text-center">
        <span className="text-sm font-bold uppercase tracking-wide text-gray-700">{mfrName}</span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={mfrName}
      className="h-20 w-28 shrink-0 object-contain object-left"
      onError={() => setFailed(true)}
    />
  );
}

function CopyBadge({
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
    <span
      className="inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium"
      style={{ borderColor: ORANGE, backgroundColor: '#FFF4EB', color: ORANGE }}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider opacity-80">{label}</span>
      <span className="min-w-0 truncate font-semibold text-gray-900">{value}</span>
      <button
        type="button"
        onClick={copy}
        title="Copier"
        className="ml-0.5 shrink-0 transition-opacity hover:opacity-70"
        style={{ color: ORANGE }}
      >
        {copied ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : <Copy className="h-3.5 w-3.5" strokeWidth={2} />}
      </button>
    </span>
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
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 h-5 w-5 shrink-0" style={{ color: ORANGE }} strokeWidth={1.75} />
      <div className="min-w-0">
        <div className="text-[10px] font-medium uppercase tracking-wider text-gray-400">{label}</div>
        <div className="truncate text-sm font-semibold text-gray-900">{value}</div>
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
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!selectedVehicle) return;
    setDetails(null);
    setFluids(null);
    setExpanded(false);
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

  const oilFluid = fluids?.[0];
  const huileValue =
    oilFluid?.volumeFrom != null
      ? `${oilFluid.volumeFrom} L → ${oilFluid.volumeTo ?? oilFluid.volumeFrom} L`
      : null;
  const viscoValue = oilFluid?.viscosities?.[0]
    ? `${oilFluid.viscosities[0]}${oilFluid.viscosities[1] ? ` → ${oilFluid.viscosities[1]}` : ' → …'}`
    : null;

  const inner = (
    <div className="space-y-4 px-5 py-5">
      {/* Header: logo | title | change */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <div className="flex min-w-0 items-start gap-4">
            <BrandLogo mfrName={brand} />

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold leading-tight text-gray-900 sm:text-2xl">
                  {model}
                </h2>
                {loadingDetails && (
                  <div
                    className="h-4 w-4 shrink-0 animate-spin rounded-full border-2"
                    style={{ borderColor: ORANGE, borderTopColor: 'transparent' }}
                  />
                )}
              </div>
              {motorisation && (
                <p className="mt-0.5 text-sm text-gray-600 sm:text-base">{motorisation}</p>
              )}

              {/* Desktop: badges under title, next to logo */}
              {(plate || vin) && (
                <div className="mt-2.5 hidden flex-wrap gap-2 sm:flex">
                  {plate && <CopyBadge label="Plaque" value={plate} icon={CarFront} />}
                  {vin && <CopyBadge label="VIN" value={vin} icon={Barcode} />}
                </div>
              )}
            </div>
          </div>

          {/* Mobile: badges flush to left edge */}
          {(plate || vin) && (
            <div className="flex min-w-0 flex-col gap-2 sm:hidden">
              {plate && <CopyBadge label="Plaque" value={plate} icon={CarFront} />}
              {vin && <CopyBadge label="VIN" value={vin} icon={Barcode} />}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={clearVehicle}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold uppercase tracking-wide transition-colors hover:bg-orange-50"
          style={{ borderColor: ORANGE, color: ORANGE }}
        >
          <ArrowLeftRight className="h-4 w-4" strokeWidth={2} />
          Changer de véhicule
        </button>
      </div>

      {/* Technical characteristics */}
      <div className="border-t border-gray-100 pt-4">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5" style={{ color: ORANGE }} strokeWidth={1.75} />
            <h3 className="text-sm font-bold uppercase tracking-wide text-gray-900">
              Caractéristiques techniques
            </h3>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide transition-opacity hover:opacity-70"
            style={{ color: ORANGE }}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? 'Masquer les détails' : 'Afficher les détails'}
            {expanded ? (
              <ChevronUp className="h-4 w-4" strokeWidth={2.5} />
            ) : (
              <ChevronDown className="h-4 w-4" strokeWidth={2.5} />
            )}
          </button>
        </div>

        {expanded && details && (
          <div className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <InfoCell label="Marque" value={brand} icon={Car} />
            <InfoCell label="Modèle" value={model} icon={CarFront} />
            <InfoCell label="Cylindres" value={details.cylinders || null} icon={Cylinder} />

            <InfoCell label="Motorisation" value={motorisation} icon={Settings2} />
            <InfoCell label="Carrosserie" value={details.bodyStyle} icon={Car} />
            <InfoCell label="Soupapes" value={details.valves || null} icon={Settings2} />

            <InfoCell
              label="Puissance"
              value={details.powerKw ? `${details.powerKw} kW / ${details.powerHp} ch` : null}
              icon={CircleGauge}
            />
            <InfoCell
              label="Cylindrée"
              value={details.cylinderCapacityCcm ? `${details.cylinderCapacityCcm} cm³` : null}
              icon={Cylinder}
            />
            <InfoCell label="Type moteur" value={details.engineType} icon={Settings2} />

            <InfoCell label="Carburant" value={details.fuelType} icon={Fuel} />
            <InfoCell label="Transmission" value={details.driveType} icon={Car} />
            <InfoCell
              label="Cylindrée L"
              value={details.cylinderCapacityLiter ? `${details.cylinderCapacityLiter} L` : null}
              icon={Cylinder}
            />

            {details.constructionIntervalFrom && (
              <InfoCell
                label="Années"
                value={`${details.constructionIntervalFrom} → ${details.constructionIntervalTo || '…'}`}
                icon={Calendar}
              />
            )}
            <InfoCell label="Code moteur" value={details.engineCode} icon={Settings2} />
            <InfoCell label="Huile" value={huileValue} icon={Droplets} />

            <InfoCell label="Viscosité" value={viscoValue} icon={Droplet} />
            <InfoCell
              label="kType TecDoc"
              value={kTypeNumber ? String(kTypeNumber) : null}
              icon={Barcode}
            />
          </div>
        )}

        {expanded && !details && !loadingDetails && (
          <p className="text-sm text-gray-400">Détails techniques indisponibles.</p>
        )}
      </div>
    </div>
  );

  if (naked) {
    return <div className="bg-white">{inner}</div>;
  }

  return (
    <div
      className="overflow-hidden rounded-2xl border-2 bg-white shadow-sm"
      style={{ borderColor: ORANGE }}
    >
      {inner}
    </div>
  );
}
