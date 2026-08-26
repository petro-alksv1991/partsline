'use client';

import { useState, useEffect, Fragment } from 'react';
import { useVehicle } from '@/context/VehicleContext';
import type { VehicleDetails } from '@/lib/tecdoc';
import type { FluidSpec } from '@prisma/client';

const ORANGE = '#FF6B00';

function CopyBadge({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium text-white"
      style={{ backgroundColor: ORANGE }}
    >
      <span className="text-white/70 text-xs uppercase tracking-wide">{label}</span>
      <span>{value}</span>
      <button onClick={copy} title="Copier" className="ml-1 hover:opacity-70 transition-opacity">
        {copied ? (
          <svg
            className="w-3.5 h-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        ) : (
          <svg
            className="w-3.5 h-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path strokeLinecap="round" d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
          </svg>
        )}
      </button>
    </span>
  );
}

function InfoCell({ label, value }: { label: string; value?: string | number | null }) {
  if (!value && value !== 0) return null;
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-gray-400 mb-0.5">{label}</div>
      <div className="text-sm font-medium text-gray-800">{value}</div>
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

  const inner = (
    <div className="px-5 py-4 space-y-3">
      {/* Назва + ім'я авто + опис */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs uppercase tracking-widest text-gray-400 font-medium mb-0.5">
            Véhicule sélectionné
          </div>
          <div className="text-base font-bold text-gray-900 leading-tight">
            {carName || mfrName}
          </div>
          {details?.description && (
            <div className="text-xs text-gray-500 mt-0.5">{details.description}</div>
          )}
        </div>
        {loadingDetails && (
          <div
            className="w-4 h-4 rounded-full border-2 animate-spin flex-shrink-0 mt-1"
            style={{ borderColor: ORANGE, borderTopColor: 'transparent' }}
          />
        )}
      </div>

      {/* Бейджі номерного знака / VIN */}
      {(plate || vin) && (
        <div className="flex flex-wrap gap-2">
          {plate && <CopyBadge label="Plaque" value={plate} />}
          {vin && <CopyBadge label="VIN" value={vin} />}
        </div>
      )}

      {/* Кнопка розгортання деталей */}
      <button
        className="flex items-center gap-1.5 text-sm font-medium pt-1"
        style={{ color: ORANGE }}
        onClick={() => setExpanded((v) => !v)}
      >
        <svg
          className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 ${expanded ? 'rotate-90' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
        <span>{expanded ? 'Moins de détails' : 'Plus de détails'}</span>
      </button>

      {/* Сітка розширених даних */}
      {expanded && details && (
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 pt-1">
          <InfoCell label="Marque" value={details.mfrName || mfrName} />
          <InfoCell label="Modèle" value={details.vehicleModelSeriesName} />
          <InfoCell label="Motorisation" value={details.description} />
          <InfoCell label="Carrosserie" value={details.bodyStyle} />
          <InfoCell
            label="Puissance"
            value={details.powerKw ? `${details.powerKw} kW / ${details.powerHp} ch` : null}
          />
          <InfoCell
            label="Cylindrée"
            value={details.cylinderCapacityCcm ? `${details.cylinderCapacityCcm} cm³` : null}
          />
          <InfoCell label="Carburant" value={details.fuelType} />
          <InfoCell label="Transmission" value={details.driveType} />
          {details.constructionIntervalFrom && (
            <InfoCell
              label="Années"
              value={`${details.constructionIntervalFrom} → ${details.constructionIntervalTo || '…'}`}
            />
          )}
          <InfoCell label="Code moteur" value={details.engineCode} />
          <InfoCell label="Cylindres" value={details.cylinders || null} />
          <InfoCell label="Soupapes" value={details.valves || null} />
          <InfoCell label="Type moteur" value={details.engineType} />
          <InfoCell
            label="Cylindrée L"
            value={details.cylinderCapacityLiter ? `${details.cylinderCapacityLiter} L` : null}
          />
          <InfoCell label="kType TecDoc" value={kTypeNumber ? String(kTypeNumber) : null} />
          {fluids?.map((fluid) => (
            <Fragment key={fluid.id}>
              <InfoCell label='Olive' value={`${fluid.volumeFrom}  L → ${fluid.volumeTo} L`} />
              <InfoCell label='Viscosité' value={`${fluid.viscosities[0]} → ${fluid.viscosities[1] || '...'}`} />
            </Fragment>
          ))}
        </div>
      )}

      {/* Кнопка зміни авто — завжди в кінці */}
      <button
        onClick={clearVehicle}
        className="rounded-xl px-5 py-2 text-sm font-semibold text-white transition-colors"
        style={{ backgroundColor: ORANGE }}
      >
        Changer de véhicule
      </button>
    </div>
  );

  if (naked) {
    return <div className="bg-white">{inner}</div>;
  }

  return (
    <div
      className="bg-white rounded-2xl overflow-hidden shadow-sm border-2"
      style={{ borderColor: ORANGE }}
    >
      {inner}
    </div>
  );
}
