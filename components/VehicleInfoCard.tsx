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
        {copied ? (
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        ) : (
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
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
      <div className="text-sm font-medium text-gray-900">{value}</div>
    </div>
  );
}

export default function VehicleInfoCard() {
  const { selectedVehicle, clearVehicle } = useVehicle();
  const [details, setDetails]     = useState<VehicleDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [expanded, setExpanded]   = useState(false);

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

  const { kTypeNumber, carName, mfrName, plate, vin } = selectedVehicle;

  return (
    <div className="border-2 rounded-2xl overflow-hidden" style={{ borderColor: ORANGE }}>
      {/* Header */}
      <div className="px-5 py-3 flex items-center gap-2" style={{ backgroundColor: ORANGE }}>
        <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round"
            d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
          <path strokeLinecap="round" strokeLinejoin="round"
            d="M13 17H9m4 0V9l3 3m-3-3L9 9m4-2H5a2 2 0 00-2 2v6" />
        </svg>
        <span className="text-white font-semibold text-base">Recherche Par Véhicule</span>
      </div>

      <div className="p-5 space-y-4">
        {/* Badges plaque / VIN */}
        {(plate || vin) && (
          <div className="flex flex-wrap gap-2">
            {plate && <CopyBadge label="Plaque" value={plate} />}
            {vin   && <CopyBadge label="VIN"    value={vin}   />}
          </div>
        )}

        {/* Nom principal */}
        <div>
          <div className="text-lg font-bold text-gray-900">{carName || mfrName}</div>
          {details && (
            <div className="text-sm text-gray-500 mt-0.5">{details.description}</div>
          )}
        </div>

        {/* Grille infos rapides */}
        {loadingDetails && (
          <div className="text-sm text-gray-400 animate-pulse">Chargement des détails…</div>
        )}

        {details && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3">
            <InfoCell label="Marque"       value={details.mfrName || mfrName} />
            <InfoCell label="Modèle"       value={details.vehicleModelSeriesName} />
            <InfoCell label="Motorisation" value={details.description} />
            <InfoCell label="Carrosserie"  value={details.bodyStyle} />
            <InfoCell label="Puissance"    value={details.powerKw ? `${details.powerKw} kW / ${details.powerHp} ch` : null} />
            <InfoCell label="Cylindrée"    value={details.cylinderCapacityCcm ? `${details.cylinderCapacityCcm} cm³` : null} />
            <InfoCell label="Carburant"    value={details.fuelType} />
            <InfoCell label="Transmission" value={details.driveType} />
            {details.constructionIntervalFrom && (
              <InfoCell label="Années"
                value={`${details.constructionIntervalFrom} → ${details.constructionIntervalTo || '…'}`} />
            )}
          </div>
        )}

        {/* Section dépliable — visible dès que details OU plate/vin est présent */}
        {(details || plate || vin) && (
          <div className="border-t pt-3">
            <button
              className="flex items-center gap-2 text-sm font-medium w-full text-left"
              style={{ color: ORANGE }}
              onClick={() => setExpanded(v => !v)}
            >
              <svg
                className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`}
                fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
              Informations sur le véhicule
            </button>

            {expanded && (
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3">
                {details && (
                  <>
                    <InfoCell label="Code moteur"         value={details.engineCode} />
                    <InfoCell label="Nombre de cylindres" value={details.cylinders || null} />
                    <InfoCell label="Soupapes"            value={details.valves || null} />
                    <InfoCell label="Type de moteur"      value={details.engineType} />
                    <InfoCell label="Type de propulsion"  value={details.driveType} />
                    <InfoCell label="Cylindrée (L)"
                      value={details.cylinderCapacityLiter ? `${details.cylinderCapacityLiter} L` : null} />
                  </>
                )}
                {plate && (
                  <div>
                    <div className="text-xs uppercase tracking-wide text-gray-400 mb-1">Plaque</div>
                    <CopyBadge label="" value={plate} />
                  </div>
                )}
                {vin && (
                  <div>
                    <div className="text-xs uppercase tracking-wide text-gray-400 mb-1">VIN</div>
                    <CopyBadge label="" value={vin} />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap gap-3 pt-1">
          <button
            onClick={clearVehicle}
            className="rounded-xl px-5 py-2 text-sm font-semibold text-white bg-green-600 hover:bg-green-700 transition-colors"
          >
            Changer de véhicule
          </button>
        </div>
      </div>
    </div>
  );
}
