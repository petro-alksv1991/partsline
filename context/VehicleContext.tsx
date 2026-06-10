'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';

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
  setVehicle: (vehicle: SelectedVehicle) => void;
  clearVehicle: () => void;
}

const VehicleCtx = createContext<VehicleState | null>(null);
const STORAGE_KEY = 'partsline_vehicle';

export const VehicleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedVehicle, setSelectedVehicle] = useState<SelectedVehicle | null>(null);
  const hydrated = useRef(false);

  // Hydratation depuis localStorage au montage
  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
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
    }
  }, []);

  const setVehicle = (vehicle: SelectedVehicle) => {
    setSelectedVehicle(vehicle);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(vehicle));
    } catch {}
  };

  const clearVehicle = () => {
    setSelectedVehicle(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  };

  return (
    <VehicleCtx.Provider value={{ selectedVehicle, setVehicle, clearVehicle }}>
      {children}
    </VehicleCtx.Provider>
  );
};

export function useVehicle(): VehicleState {
  const ctx = useContext(VehicleCtx);
  if (!ctx) throw new Error('useVehicle must be used inside VehicleProvider');
  return ctx;
}
