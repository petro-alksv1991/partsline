'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type SearchTab = 'PLATE' | 'VEH' | 'VIN' | 'REF';

export interface SelectedVehicle {
  kTypeNumber: number;
  carName: string;
  mfrName: string;
  plate?: string;
  vin?: string;
  searchTab?: SearchTab;
}

interface VehicleState {
  selectedVehicle: SelectedVehicle | null;
  /**
   * `false` tant que localStorage n'a pas été relu (1er rendu client). Les consommateurs qui déclenchent
   * un fetch dépendant du véhicule DOIVENT attendre `true` : sinon ils partent une 1re fois avec
   * selectedVehicle=null (chemin non filtré, coûteux) puis une 2e fois avec le kType hydraté — le 1er
   * résultat étant jeté. On garde l'hydratation dans un effet (et non un initialiseur `useState`) pour
   * ne pas créer de divergence SSR/client : le serveur n'a pas accès à localStorage.
   */
  hydrated: boolean;
  setVehicle: (vehicle: SelectedVehicle) => void;
  clearVehicle: () => void;
}

const VehicleCtx = createContext<VehicleState | null>(null);
const STORAGE_KEY = 'partsline_vehicle';

export const VehicleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedVehicle, setSelectedVehicle] = useState<SelectedVehicle | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const hydratedOnce = useRef(false);

  // Hydratation depuis localStorage au montage
  useEffect(() => {
    if (hydratedOnce.current) return;
    hydratedOnce.current = true;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        const isValid =
          parsed &&
          typeof parsed.kTypeNumber === 'number' &&
          parsed.kTypeNumber > 0 &&
          !(parsed.plate && !parsed.vin);

        if (isValid) {
          setSelectedVehicle(parsed as SelectedVehicle);
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    } finally {
      setHydrated(true);   // TOUJOURS signalé (même sans véhicule stocké) → débloque les consommateurs
    }
  }, []);

  const setVehicle = useCallback((vehicle: SelectedVehicle) => {
    setSelectedVehicle(vehicle);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(vehicle));
    } catch {}
  }, []);

  const clearVehicle = useCallback(() => {
    setSelectedVehicle(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }, []);

  // Valeur mémoïsée : sans cela, chaque rendu du provider (donc du layout) recrée l'objet et
  // re-rend TOUS les consommateurs du contexte.
  const value = useMemo(
    () => ({ selectedVehicle, hydrated, setVehicle, clearVehicle }),
    [selectedVehicle, hydrated, setVehicle, clearVehicle],
  );

  return <VehicleCtx.Provider value={value}>{children}</VehicleCtx.Provider>;
};

export function useVehicle(): VehicleState {
  const ctx = useContext(VehicleCtx);
  if (!ctx) throw new Error('useVehicle must be used inside VehicleProvider');
  return ctx;
}
