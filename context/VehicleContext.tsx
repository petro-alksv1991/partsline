'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';

export interface SelectedVehicle {
  kTypeNumber: number;
  carName: string;
  mfrName: string;
  plate?: string;
  vin?: string;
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
      if (stored) setSelectedVehicle(JSON.parse(stored) as SelectedVehicle);
    } catch {}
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
