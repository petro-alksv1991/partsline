'use client';

import { useState, useEffect } from 'react';
import { useVehicle } from '@/context/VehicleContext';
import type { VehicleDetails } from '@/lib/tecdoc';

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
    <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium text-white"
      style={{ backgroundColor: ORANGE }}>
      <span className="text-white/70 text-xs uppercase tracking-wide">{label}</span>
      <span>{value}</span>
      <button onClick={copy} title="Copier" className="ml-1 hover:opacity-70 transition-opacity">
        {copied
          ? <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
          : <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><rect x="9" y="9" width="13" height="13" rx="2" /><path strokeLinecap="round" d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" /></svg>
        }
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

export default function VehicleInfoCard() {
  const { selectedVehicle, clearVehicle } = useVehicle();
  const [details, setDetails]             = useState<VehicleDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [expanded, setExpanded]           = useState(false);

  useEffect(() => {
    if (!selectedVehicle) return;
    setDetails(null);
    setLoadingDetails(true);
    fetch(`/api/vehicles/details?ktype=${selectedVehicle.kTypeNumber}`)
      .then(r => r.json())
      .then(d => { if (d.ok) setDetails(d.details); })
      .catch(() => {})
      .finally(() => setLoadingDetails(false));
  }, [selectedVehicle?.kTypeNumber]);

  if (!selectedVehicle) return null;

  const { carName, mfrName, plate, vin } = selectedVehicle;

  return (
    <div className="bg-white rounded-2xl overflow-hidden shadow-sm border-2" style={{ borderColor: ORANGE }}>
      {/* Header */}
      <div className="px-4 py-2.5 flex items-center justify-between border-b border-gray-100">
        <div>
          <div className="text-xs uppercase tracking-widest text-gray-400 font-medium">Véhicule sélectionné</div>
          <div className="text-sm font-bold text-gray-900 leading-tight">{carName || mfrName}</div>
          {details && <div className="text-xs text-gray-500">{details.description}</div>}
        </div>
        {loadingDetails && (
          <div className="w-4 h-4 rounded-full border-2 animate-spin flex-shrink-0"
            style={{ borderColor: ORANGE, borderTopColor: 'transparent' }} />
        )}
      </div>

      <div className="p-3 space-y-3">
        {(plate || vin) && (
          <div className="flex flex-wrap gap-2">
            {plate && <CopyBadge label="Plaque" value={plate} />}
            {vin   && <CopyBadge label="VIN"    value={vin}   />}
          </div>
        )}

        {details && (
          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
            <InfoCell label="Marque"       value={details.mfrName || mfrName} />
            <InfoCell label="Modèle"       value={details.vehicleModelSeriesName} />
            <InfoCell label="Motorisation" value={details.description} />
            <InfoCell label="Carrosserie"  value={details.bodyStyle} />
            <InfoCell label="Puissance"    value={details.powerKw ? `${details.powerKw} kW / ${details.powerHp} ch` : null} />
            <InfoCell label="Cylindrée"    value={details.cylinderCapacityCcm ? `${details.cylinderCapacityCcm} cm³` : null} />
            <InfoCell label="Carburant"    value={details.fuelType} />
            <InfoCell label="Transmission" value={details.driveType} />
            {details.constructionIntervalFrom && (
              <InfoCell label="Années" value={`${details.constructionIntervalFrom} → ${details.constructionIntervalTo || '…'}`} />
            )}
          </div>
        )}

        {(details || plate || vin) && (
          <div className="border-t pt-2.5">
            <button className="flex items-center gap-1.5 text-xs font-medium w-full text-left"
              style={{ color: ORANGE }} onClick={() => setExpanded(v => !v)}>
              <svg className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
                fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
              Plus de détails
            </button>
            {expanded && details && (
              <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2.5">
                <InfoCell label="Code moteur"  value={details.engineCode} />
                <InfoCell label="Cylindres"    value={details.cylinders || null} />
                <InfoCell label="Soupapes"     value={details.valves || null} />
                <InfoCell label="Type moteur"  value={details.engineType} />
                <InfoCell label="Propulsion"   value={details.driveType} />
                <InfoCell label="Cylindrée L"  value={details.cylinderCapacityLiter ? `${details.cylinderCapacityLiter} L` : null} />
                {plate && <InfoCell label="Plaque" value={plate} />}
                {vin   && <InfoCell label="VIN"    value={vin}   />}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-0.5">
          <button onClick={clearVehicle}
            className="rounded-xl px-4 py-1.5 text-sm font-semibold text-white transition-colors"
            style={{ backgroundColor: ORANGE }}>
            Changer de véhicule
          </button>
        </div>
      </div>
    </div>
  );
}
