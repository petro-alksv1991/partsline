'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { TecDocMake, TecDocModelSeries, TecDocEngine } from '@/lib/tecdoc';
import { useVehicle, type SelectedVehicle, type SearchTab } from '@/context/VehicleContext';
import VehicleInfoCard from '@/components/VehicleInfoCard';

// ─── PlateSearch ──────────────────────────────────────────────────────────────

export function PlateSearch({ onFound }: { onFound: (v: SelectedVehicle) => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const form  = new FormData(e.currentTarget);
    const plate = String(form.get('plate') ?? '').trim();

    if (!plate) {
      setError("Veuillez entrer une plaque d'immatriculation");
      setLoading(false);
      return;
    }

    try {
      const res  = await fetch(`/api/vehicles/resolve?type=plate&q=${encodeURIComponent(plate)}`);
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(data.error || 'Erreur lors de la recherche');
        setLoading(false);
        return;
      }

      onFound({
        kTypeNumber: data.kTypeNumber,
        carName:     data.carName,
        mfrName:     data.mfrName,
        plate,
        ...(data.vin ? { vin: data.vin } : {}),
      });
    } catch {
      setError('Erreur de connexion au serveur');
      setLoading(false);
    }
  }

  return (
    <div>
      <form className="flex gap-3" onSubmit={onSubmit}>
        <input
          name="plate"
          className="border rounded-xl px-3 py-2 flex-1"
          placeholder="AA-123-AA"
          required
          disabled={loading}
        />
        <button
          type="submit"
          className="rounded-xl px-4 py-2 bg-black text-white disabled:opacity-50 shrink-0"
          disabled={loading}
        >
          {loading ? 'Recherche…' : 'Rechercher'}
        </button>
      </form>
      {error && (
        <div className="mt-3 p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>
      )}
    </div>
  );
}

// ─── VehicleSearch ────────────────────────────────────────────────────────────

export function VehicleSearch({ onFound }: { onFound: (v: SelectedVehicle) => void }) {
  const [makes,        setMakes]        = useState<TecDocMake[]>([]);
  const [modelSeries,  setModelSeries]  = useState<TecDocModelSeries[]>([]);
  const [engines,      setEngines]      = useState<TecDocEngine[]>([]);

  const [selectedMfrId,         setSelectedMfrId]         = useState<number | null>(null);
  const [selectedModelSeriesId, setSelectedModelSeriesId] = useState<number | null>(null);
  const [selectedKType,         setSelectedKType]         = useState<number | null>(null);

  const [loadingMakes,   setLoadingMakes]   = useState(false);
  const [loadingModels,  setLoadingModels]  = useState(false);
  const [loadingEngines, setLoadingEngines] = useState(false);
  const [error,          setError]          = useState<string | null>(null);

  useEffect(() => {
    setLoadingMakes(true);
    fetch('/api/vehicles/makes')
      .then(r => r.json())
      .then(d => { if (d.ok) setMakes(d.makes); })
      .catch(() => {})
      .finally(() => setLoadingMakes(false));
  }, []);

  useEffect(() => {
    if (selectedMfrId === null) {
      setModelSeries([]); setSelectedModelSeriesId(null); return;
    }
    setLoadingModels(true);
    setModelSeries([]); setSelectedModelSeriesId(null); setEngines([]); setSelectedKType(null);
    fetch(`/api/vehicles/models?mfrId=${selectedMfrId}`)
      .then(r => r.json())
      .then(d => { if (d.ok) setModelSeries(d.models); })
      .catch(() => {})
      .finally(() => setLoadingModels(false));
  }, [selectedMfrId]);

  useEffect(() => {
    if (selectedMfrId === null || selectedModelSeriesId === null) {
      setEngines([]); setSelectedKType(null); return;
    }
    setLoadingEngines(true);
    setEngines([]); setSelectedKType(null);
    fetch(`/api/vehicles/engines?mfrId=${selectedMfrId}&modelSeriesId=${selectedModelSeriesId}`)
      .then(r => r.json())
      .then(d => { if (d.ok) setEngines(d.engines); })
      .catch(() => {})
      .finally(() => setLoadingEngines(false));
  }, [selectedMfrId, selectedModelSeriesId]);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedKType) { setError('Sélectionnez une motorisation'); return; }
    const make  = makes.find(m => m.mfrId === selectedMfrId);
    const model = modelSeries.find(m => m.vehicleModelSeriesId === selectedModelSeriesId);
    onFound({
      kTypeNumber: selectedKType,
      carName:     [make?.mfrName, model?.vehicleModelSeriesName].filter(Boolean).join(' '),
      mfrName:     make?.mfrName ?? '',
    });
  }

  const selectClass = 'border rounded-xl px-3 py-2 bg-white text-sm disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <form className="flex flex-col gap-3" onSubmit={onSubmit}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <select
          className={selectClass}
          disabled={loadingMakes || makes.length === 0}
          value={selectedMfrId ?? ''}
          onChange={e => setSelectedMfrId(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">{loadingMakes ? 'Chargement…' : 'Marque'}</option>
          {makes.map(m => (
            <option key={m.mfrId} value={m.mfrId}>{m.mfrName}</option>
          ))}
        </select>

        <select
          className={selectClass}
          disabled={!selectedMfrId || loadingModels}
          value={selectedModelSeriesId ?? ''}
          onChange={e => setSelectedModelSeriesId(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">{loadingModels ? 'Chargement…' : 'Modèle'}</option>
          {modelSeries.map(m => (
            <option key={m.vehicleModelSeriesId} value={m.vehicleModelSeriesId}>
              {m.vehicleModelSeriesName}
            </option>
          ))}
        </select>

        <select
          className={selectClass}
          disabled={!selectedModelSeriesId || loadingEngines}
          value={selectedKType ?? ''}
          onChange={e => setSelectedKType(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">{loadingEngines ? 'Chargement…' : 'Motorisation'}</option>
          {['Diesel', 'Essence', 'Hybride', 'Électrique', 'Autre'].map(fuelGroup => {
            const group = engines.filter(e => {
              const ft = e.engineType?.toLowerCase() ?? '';
              if (fuelGroup === 'Diesel')     return ft.includes('diesel');
              if (fuelGroup === 'Essence')    return ft.includes('essence') || ft.includes('petrol') || ft.includes('benzi');
              if (fuelGroup === 'Hybride')    return ft.includes('hybrid');
              if (fuelGroup === 'Électrique') return ft.includes('electr') || ft.includes('électr');
              return !['diesel', 'essence', 'petrol', 'hybrid', 'electr', 'électr', 'benzi'].some(k => ft.includes(k));
            });
            if (group.length === 0) return null;
            return (
              <optgroup key={fuelGroup} label={`── ${fuelGroup} ──`}>
                {group.map(e => (
                  <option key={e.kTypeNumber} value={e.kTypeNumber}>
                    {e.description} {e.powerKw}kW {e.cylinderCapacityCcm}cm³ ({e.constructionIntervalFrom} → {e.constructionIntervalTo})
                  </option>
                ))}
              </optgroup>
            );
          })}
        </select>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={!selectedKType}
        className="rounded-xl px-4 py-2 bg-black text-white font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-800 transition-colors"
      >
        Rechercher les pièces
      </button>
    </form>
  );
}

// ─── VinSearch ────────────────────────────────────────────────────────────────

export function VinSearch({ onFound }: { onFound: (v: SelectedVehicle) => void }) {
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState<string | null>(null);
  const [vinValue, setVinValue] = useState('');

  const vinValid    = /^[A-HJ-NPR-Z0-9]{17}$/i.test(vinValue.replace(/\s/g, ''));
  const vinTooShort = vinValue.replace(/\s/g, '').length > 0 && vinValue.replace(/\s/g, '').length < 17;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const vin = vinValue.replace(/\s/g, '').toUpperCase();
    if (!vinValid) {
      setError('VIN invalide — 17 caractères alphanumériques requis (I, O, Q exclus)');
      return;
    }

    setLoading(true);
    try {
      const res  = await fetch(`/api/vehicles/resolve?type=vin&q=${encodeURIComponent(vin)}`);
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(data.error || 'Véhicule non trouvé');
        setLoading(false);
        return;
      }

      onFound({
        kTypeNumber: data.kTypeNumber,
        carName:     data.carName,
        mfrName:     data.mfrName,
        vin,
        ...(data.plate ? { plate: data.plate } : {}),
      });
    } catch {
      setError('Erreur de connexion au serveur');
      setLoading(false);
    }
  }

  return (
    <div className="w-full md:max-w-xl">
      <form className="flex gap-3 flex-col md:flex-row" onSubmit={onSubmit}>
        <div className="flex-1">
          <input
            className={`border rounded-xl px-3 py-2 w-full font-mono ${vinTooShort ? 'border-amber-400' : ''}`}
            placeholder="Ex: WDD2050421F123456"
            value={vinValue}
            onChange={e => { setVinValue(e.target.value); setError(null); }}
            disabled={loading}
            maxLength={20}
          />
          {vinTooShort && (
            <p className="mt-1 text-xs text-amber-600">
              {vinValue.replace(/\s/g, '').length} / 17 caractères
            </p>
          )}
        </div>
        <button
          type="submit"
          className="rounded-xl px-4 py-2 bg-black text-white disabled:opacity-50 shrink-0"
          disabled={loading || !vinValid}
        >
          {loading ? 'Recherche…' : 'Rechercher'}
        </button>
      </form>
      <p className="mt-2 text-xs text-gray-400">
        17 caractères — visible sur la carte grise (rubrique E)
      </p>
      {error && (
        <div className="mt-3 p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>
      )}
    </div>
  );
}

// ─── RefSearch ────────────────────────────────────────────────────────────────

export function RefSearch() {
  const router = useRouter();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const raw  = String(form.get('q') ?? form.get('plate') ?? '').trim();
    if (!raw) return;
    router.push(`/search?plate=${encodeURIComponent(raw.replace(/\s+/g, ' '))}`);
  }

  return (
    <form className="flex gap-3 flex-col md:flex-row" onSubmit={onSubmit}>
      <input
        className="border rounded-xl px-3 py-2 w-full"
        name="q"
        placeholder="Numéro ou nom de l'article"
        aria-label="Recherche par numéro ou nom d'article"
      />
      <button type="submit" className="rounded-xl px-4 py-2 bg-black text-white">
        Recherche
      </button>
    </form>
  );
}

// ─── VehicleSearchPanel / VehicleSearchWidget (icon tabs) ────────────────────

const SEARCH_TABS: { key: SearchTab; label: string; image: string }[] = [
  { key: 'PLATE', label: 'Par Plaque',    image: '/images/plaque.jpeg' },
  { key: 'VEH',   label: 'Par Véhicule',  image: '/images/voiture.png' },
  { key: 'VIN',   label: 'Par VIN',       image: '/images/vin.png' },
  { key: 'REF',   label: 'Par Référence', image: '/images/pieces-de-voiture-2.png' },
];

const ORANGE = '#FF6B00';

function IconNav({ tab, onTabClick }: { tab: SearchTab; onTabClick: (key: SearchTab) => void }) {
  return (
    <div className="grid grid-cols-4 border-b">
      {SEARCH_TABS.map(({ key, label, image }) => {
        const active = tab === key;
        return (
          <button
            key={key}
            onClick={() => onTabClick(key)}
            className="flex flex-col items-center gap-1.5 py-3 px-2 text-center transition-colors relative"
            style={{ backgroundColor: active ? '#fff7f0' : 'white' }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt={label} className="w-10 h-10 object-contain" />
            <span className="text-xs font-medium leading-tight"
              style={{ color: active ? ORANGE : '#6b7280' }}>
              {label}
            </span>
            {active && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-t-full"
                style={{ backgroundColor: ORANGE }} />
            )}
          </button>
        );
      })}
    </div>
  );
}

// ─── VehicleSearchPanel (icon tabs only, no vehicle state — usage externe) ────

export function VehicleSearchPanel({ onFound }: { onFound: (v: SelectedVehicle) => void }) {
  const [tab, setTab] = useState<SearchTab>('PLATE');

  return (
    <div className="border rounded-2xl overflow-hidden">
      <IconNav tab={tab} onTabClick={setTab} />
      <div className="p-4">
        {tab === 'PLATE' && <PlateSearch   onFound={onFound} />}
        {tab === 'VEH'   && <VehicleSearch onFound={onFound} />}
        {tab === 'VIN'   && <VinSearch     onFound={onFound} />}
        {tab === 'REF'   && <RefSearch />}
      </div>
    </div>
  );
}

// ─── VehicleSearchWidget (autonome — gère selectedVehicle en interne) ─────────
//
// Véhicule sélectionné → onglet source unique (non-cliquable) + VehicleInfoCard.
// Pas de véhicule       → 4 onglets + formulaire de l'onglet actif.
// "Changer de véhicule" → clearVehicle() → retour aux 4 onglets.

export function VehicleSearchWidget() {
  const { selectedVehicle, setVehicle } = useVehicle();
  const [tab, setTab] = useState<SearchTab>('PLATE');

  function found(searchTab: SearchTab) {
    return (v: SelectedVehicle) => setVehicle({ ...v, searchTab });
  }

  // ── Véhicule sélectionné : onglet source unique + carte ─────────────────────
  if (selectedVehicle) {
    const sourceTab = SEARCH_TABS.find(t => t.key === selectedVehicle.searchTab) ?? SEARCH_TABS[0];
    return (
      <div className="border rounded-2xl overflow-hidden">
        {/* Onglet unique — indicateur visuel uniquement, pas cliquable */}
        <div className="border-b flex">
          <div
            className="flex flex-col items-center gap-1.5 py-3 px-4 text-center relative"
            style={{ backgroundColor: '#fff7f0' }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sourceTab.image} alt={sourceTab.label} className="w-10 h-10 object-contain" />
            <span className="text-xs font-medium" style={{ color: ORANGE }}>
              {sourceTab.label}
            </span>
            <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-t-full"
              style={{ backgroundColor: ORANGE }} />
          </div>
        </div>
        <VehicleInfoCard naked />
      </div>
    );
  }

  // ── Pas de véhicule : 4 onglets + formulaire ────────────────────────────────
  return (
    <div className="border rounded-2xl overflow-hidden">
      <IconNav tab={tab} onTabClick={setTab} />
      <div className="p-4">
        {tab === 'PLATE' && <PlateSearch   onFound={found('PLATE')} />}
        {tab === 'VEH'   && <VehicleSearch onFound={found('VEH')}   />}
        {tab === 'VIN'   && <VinSearch     onFound={found('VIN')}   />}
        {tab === 'REF'   && <RefSearch />}
      </div>
    </div>
  );
}
