"use client";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BRANDS } from "@/components/common/Brands";
import type { TecDocMake, TecDocModelSeries, TecDocEngine } from "@/lib/tecdoc";
import { useVehicle, type SelectedVehicle } from "@/context/VehicleContext";
import VehicleInfoCard from "@/components/VehicleInfoCard";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
applyGoogleTranslateFix();

export type UICategory = {
  title: string;
  slug: string;
  image?: string | null;
  items: UICategory[];
  icon?: ReactNode;
  name?: string;
};

export type ContactInfo = {
  title: string;
  subtitle?: string | null;
  phone?: string | null;
  email?: string | null;
};

type Props = {
  cats: UICategory[];
  contact: ContactInfo | null;
};

export function HomeInner({ cats, contact }: Props) {
  const [tab, setTab] = useState<"PLATE" | "VEH" | "VIN" | "REF">("PLATE");
  const { selectedVehicle, setVehicle } = useVehicle();

  const handleVehicleFound = useCallback((vehicle: SelectedVehicle) => {
    setVehicle(vehicle);
  }, [setVehicle]);

  return (
    <div className="min-h-screen bg-white text-gray-900">
      <section className="max-w-7xl mx-auto px-4 py-8">
        <h1 className="text-2xl md:text-3xl font-semibold">
          Trouvez vos pièces
        </h1>
        <p className="text-gray-600 mt-1">
          EUR • Recherche par immatriculation, VIN, véhicule ou référence
        </p>
        <div className="mt-5 grid gap-6 md:grid-cols-3">
          {/* LEFT: vehicle card or search */}
          <div className="md:col-span-2">
            {selectedVehicle ? (
              <VehicleInfoCard />
            ) : (
              <div className="border rounded-2xl p-4">
                <div className="flex flex-wrap gap-2">
                  {[
                    ["PLATE", "Par immatriculation"],
                    ["VEH",   "Par véhicule"],
                    ["VIN",   "Par VIN"],
                    ["REF",   "Par référence/nom"],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setTab(key as "PLATE" | "VEH" | "VIN" | "REF")}
                      className={`px-3 py-2 rounded-xl text-sm border ${tab === key ? "bg-black text-white" : "bg-white"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="mt-4">
                  {tab === "PLATE" && <PlateSearch onFound={handleVehicleFound} />}
                  {tab === "VEH"   && <VehicleSearch onFound={handleVehicleFound} />}
                  {tab === "VIN"   && <VinSearch onFound={handleVehicleFound} />}
                  {tab === "REF"   && <RefSearch />}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: contacts card */}
          <aside className="border rounded-2xl p-4 h-fit md:sticky md:top-4">
            <h3 className="text-lg font-semibold">{contact?.title ?? ""}</h3>
            <p className="mt-1 text-sm text-gray-600">
              {contact?.subtitle ?? ""}
            </p>

            <div className="mt-4">
              <div className="text-xs uppercase text-gray-500">Téléphone</div>
              <a
                href={
                  contact?.phone
                    ? `tel:${contact.phone.replace(/\s+/g, "")}`
                    : ""
                }
                className="text-base md:text-lg font-semibold text-gray-900"
              >
                {contact?.phone ?? ""}
              </a>
            </div>

            <div className="mt-3">
              <div className="text-xs uppercase text-gray-500">Email</div>
              <a
                href={contact?.email ? `mailto:${contact.email}` : "#"}
                className="text-base font-medium text-gray-900"
              >
                {contact?.email ?? ""}
              </a>
            </div>
          </aside>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 pb-12">
        <h2 className="text-2xl md:text-3xl font-semibold">
          Toutes nos pièces auto, pièces détachées
        </h2>
        <p className="text-orange-600 font-semibold mt-1">
          Pièces détachées automobile par famille de produit
        </p>

        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {cats.map((cat, index) => (
            <article key={cat.slug} className="border rounded-2xl p-4">
              <div className="mb-3 relative h-40 rounded-lg bg-gray-100 overflow-hidden">
                {cat.image ? (
                  <Image
                    src={cat.image}
                    alt={cat.title}
                    fill
                    priority={index === 0}
                    sizes="(min-width: 1024px) 25vw, 50vw"
                    style={{ objectFit: "fill" }}
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center">
                    {cat.icon}
                  </div>
                )}
              </div>
              <h3 className="text-orange-600 font-semibold uppercase text-sm">
                <a href={`/category/${cat.slug}`}>{cat.title}</a>
              </h3>
              <ul className="mt-3 space-y-2 text-sm">
                {cat.items.map((it, i) => (
                  <li
                    key={i}
                    className="flex items-start justify-between gap-2"
                  >
                    <a
                      href={`/category/${cat.slug}?sub=${it.slug}`}
                      className="hover:underline"
                    >
                      {it.name}
                    </a>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="brands-heading"
        className="max-w-7xl mx-auto px-4 pb-12"
      >
        <h2 id="brands-heading" className="text-xl sm:text-2xl font-semibold">
          Pièces détachées de grandes marques
        </h2>
        <ul className="mt-6 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4">
          {BRANDS.map((b, i) => (
            <li
              key={b.name}
              className="flex items-center justify-center rounded-xl border bg-white py-4 px-3 shadow-sm"
              title={b.name}
            >
              <Image
                src={b.src}
                alt={b.name}
                width={254}
                height={186}
                className="h-10 md:h-12 lg:h-14 w-auto object-contain"
                sizes="(min-width: 1024px) 12.5vw, (min-width: 640px) 25vw, 50vw"
                priority={i === 0}
              />
            </li>
          ))}
        </ul>
      </section>

      <footer className="py-10 text-center text-sm text-gray-500">
        <Link href="/about" className="text-blue-700 hover:underline">
          Qui Sommes Nous
        </Link>
        <span className="mx-2 text-gray-400">•</span>
        <Link href="/livraison" className="hover:text-blue-700">
          Informations Livraison
        </Link>
        <span className="mx-2 text-gray-400">•</span>© PARTSLINE
      </footer>
    </div>
  );
}

// Приклади форматів номерних знаків за країною — визначені поза компонентом, бо незмінні
const plateFormats: Record<string, string> = {
  FR: "AA-123-AA",
  PL: "AB 12345",
  UA: "AA 1234 BB",
  DE: "B-AB 1234",
  ES: "1234 ABC",
  IT: "AB 123 CD",
};

function PlateSearch({ onFound }: { onFound: (v: SelectedVehicle) => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCountry, setSelectedCountry] = useState("FR");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const form = new FormData(e.currentTarget);
    const plate = String(form.get("plate") ?? "").trim();

    if (!plate) {
      setError("Veuillez entrer une plaque d'immatriculation");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/search/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "plate", q: plate }),
      });

      const data = await response.json();

      if (!response.ok || !data.ok) {
        setError(data.error || "Erreur lors de la recherche");
        setLoading(false);
        return;
      }

      onFound({
        kTypeNumber: data.kTypeNumber,
        carName:     data.vehicle.carName,
        mfrName:     data.vehicle.mfrName,
        plate,
        ...(data.vehicle.vin ? { vin: data.vehicle.vin } : {}),
      });
    } catch {
      setError("Erreur de connexion au serveur");
      setLoading(false);
    }
  }

  return (
    <div>
      <form
        className="grid grid-cols-1 md:grid-cols-4 gap-3"
        onSubmit={onSubmit}
      >
        <select
          name="country"
          className="border rounded-xl px-3 py-2"
          value={selectedCountry}
          onChange={(e) => setSelectedCountry(e.target.value)}
          disabled={loading}
        >
          {["FR", "PL", "UA", "DE", "ES", "IT"].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          name="plate"
          className="border rounded-xl px-3 py-2 md:col-span-2"
          placeholder={plateFormats[selectedCountry] || "AA-123-AA"}
          required
          disabled={loading}
        />
        <button
          type="submit"
          className="rounded-xl px-4 py-2 bg-black text-white disabled:opacity-50"
          disabled={loading}
        >
          {loading ? "Recherche..." : "Rechercher"}
        </button>
      </form>
      {error && (
        <div className="mt-3 p-3 rounded-lg bg-red-50 text-red-700 text-sm">
          {error}
        </div>
      )}
    </div>
  );
}

function VehicleSearch({ onFound }: { onFound: (v: SelectedVehicle) => void }) {

  const [makes,        setMakes]        = useState<TecDocMake[]>([]);
  const [modelSeries,  setModelSeries]  = useState<TecDocModelSeries[]>([]);
  const [engines,      setEngines]      = useState<TecDocEngine[]>([]);

  const [selectedMfrId,        setSelectedMfrId]        = useState<number | null>(null);
  const [selectedModelSeriesId, setSelectedModelSeriesId] = useState<number | null>(null);
  const [selectedKType,        setSelectedKType]        = useState<number | null>(null);

  const [loadingMakes,   setLoadingMakes]   = useState(false);
  const [loadingModels,  setLoadingModels]  = useState(false);
  const [loadingEngines, setLoadingEngines] = useState(false);
  const [loading,        setLoading]        = useState(false);
  const [error,          setError]          = useState<string | null>(null);

  // Завантаження марок при монтуванні
  useEffect(() => {
    setLoadingMakes(true);
    fetch('/api/vehicles/makes')
      .then(r => r.json())
      .then(d => { if (d.ok) setMakes(d.makes); })
      .catch(() => {})
      .finally(() => setLoadingMakes(false));
  }, []);

  // Завантаження серій моделей при виборі марки
  useEffect(() => {
    if (selectedMfrId === null) { setModelSeries([]); setSelectedModelSeriesId(null); return; }
    setLoadingModels(true);
    setModelSeries([]);
    setSelectedModelSeriesId(null);
    setEngines([]);
    setSelectedKType(null);
    fetch(`/api/vehicles/models?mfrId=${selectedMfrId}`)
      .then(r => r.json())
      .then(d => { if (d.ok) setModelSeries(d.models); })
      .catch(() => {})
      .finally(() => setLoadingModels(false));
  }, [selectedMfrId]);

  // Завантаження варіантів двигунів при виборі моделі
  useEffect(() => {
    if (selectedMfrId === null || selectedModelSeriesId === null) { setEngines([]); setSelectedKType(null); return; }
    setLoadingEngines(true);
    setEngines([]);
    setSelectedKType(null);
    fetch(`/api/vehicles/engines?mfrId=${selectedMfrId}&modelSeriesId=${selectedModelSeriesId}`)
      .then(r => r.json())
      .then(d => { if (d.ok) setEngines(d.engines); })
      .catch(() => {})
      .finally(() => setLoadingEngines(false));
  }, [selectedMfrId, selectedModelSeriesId]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedKType) { setError("Sélectionnez une motorisation"); return; }
    setError(null);
    setLoading(true);
    try {
      const res  = await fetch('/api/search/results', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'ktype', q: String(selectedKType) }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) { setError(data.error || 'Véhicule non trouvé'); return; }
      onFound({
        kTypeNumber: data.kTypeNumber,
        carName:     data.vehicle.carName,
        mfrName:     data.vehicle.mfrName,
      });
    } catch {
      setError("Erreur de connexion au serveur");
    } finally {
      setLoading(false);
    }
  }

  const selectClass = "border rounded-xl px-3 py-2 bg-white text-sm disabled:opacity-40 disabled:cursor-not-allowed";

  return (
    <form className="flex flex-col gap-3" onSubmit={onSubmit}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Marque */}
        <select
          className={selectClass}
          disabled={loadingMakes || makes.length === 0}
          value={selectedMfrId ?? ""}
          onChange={e => setSelectedMfrId(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">{loadingMakes ? "Chargement…" : "Marque"}</option>
          {makes.map(m => (
            <option key={m.mfrId} value={m.mfrId}>{m.mfrName}</option>
          ))}
        </select>

        {/* Modèle */}
        <select
          className={selectClass}
          disabled={!selectedMfrId || loadingModels}
          value={selectedModelSeriesId ?? ""}
          onChange={e => setSelectedModelSeriesId(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">{loadingModels ? "Chargement…" : "Modèle"}</option>
          {modelSeries.map(m => (
            <option key={m.vehicleModelSeriesId} value={m.vehicleModelSeriesId}>
              {m.vehicleModelSeriesName}
            </option>
          ))}
        </select>

        {/* Motorisation */}
        <select
          className={selectClass}
          disabled={!selectedModelSeriesId || loadingEngines}
          value={selectedKType ?? ""}
          onChange={e => setSelectedKType(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">{loadingEngines ? "Chargement…" : "Motorisation"}</option>
          {['Diesel', 'Essence', 'Hybride', 'Électrique', 'Autre'].map(fuelGroup => {
            const group = engines.filter(e => {
              const ft = e.engineType?.toLowerCase() ?? '';
              if (fuelGroup === 'Diesel')     return ft.includes('diesel');
              // 'benzi' — польський варіант слова «бензин», зустрічається в даних TecDoc для польських авто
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
        disabled={!selectedKType || loading}
        className="rounded-xl px-4 py-2 bg-black text-white font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-800 transition-colors"
      >
        {loading ? "Recherche en cours…" : "Rechercher les pièces"}
      </button>
    </form>
  );
}

function VinSearch({ onFound }: { onFound: (v: SelectedVehicle) => void }) {
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState<string | null>(null);
  const [vinValue, setVinValue] = useState("");

  const vinValid = /^[A-HJ-NPR-Z0-9]{17}$/i.test(vinValue.replace(/\s/g, ""));
  const vinTooShort = vinValue.replace(/\s/g, "").length > 0 && vinValue.replace(/\s/g, "").length < 17;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const vin = vinValue.replace(/\s/g, "").toUpperCase();
    if (!vinValid) {
      setError("VIN invalide — 17 caractères alphanumériques requis (I, O, Q exclus)");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/search/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "vin", q: vin }),
      });

      const data = await response.json();

      if (!response.ok || !data.ok) {
        setError(data.error || "Véhicule non trouvé");
        setLoading(false);
        return;
      }

      onFound({
        kTypeNumber: data.kTypeNumber,
        carName:     data.vehicle.carName,
        mfrName:     data.vehicle.mfrName,
        vin,
      });
    } catch {
      setError("Erreur de connexion au serveur");
      setLoading(false);
    }
  }

  return (
    <div className="w-full md:max-w-xl">
      <form className="flex gap-3 flex-col md:flex-row" onSubmit={onSubmit}>
        <div className="flex-1">
          <input
            className={`border rounded-xl px-3 py-2 w-full font-mono ${
              vinTooShort ? "border-amber-400" : ""
            }`}
            placeholder="Ex: WDD2050421F123456"
            value={vinValue}
            onChange={e => { setVinValue(e.target.value); setError(null); }}
            disabled={loading}
            maxLength={20}
          />
          {vinTooShort && (
            <p className="mt-1 text-xs text-amber-600">
              {vinValue.replace(/\s/g, "").length} / 17 caractères
            </p>
          )}
        </div>
        <button
          type="submit"
          className="rounded-xl px-4 py-2 bg-black text-white disabled:opacity-50 shrink-0"
          disabled={loading || !vinValid}
        >
          {loading ? "Recherche..." : "Rechercher"}
        </button>
      </form>
      <p className="mt-2 text-xs text-gray-400">
        17 caractères — visible sur la carte grise (rubrique E)
      </p>
      {error && (
        <div className="mt-3 p-3 rounded-lg bg-red-50 text-red-700 text-sm">
          {error}
        </div>
      )}
    </div>
  );
}

function RefSearch() {
  const router = useRouter();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const raw = String(form.get("q") ?? form.get("plate") ?? "").trim();
    if (!raw) return;
    const q = raw.replace(/\s+/g, " ");
    router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  return (
    <form className="flex gap-3 flex-col md:flex-row" onSubmit={onSubmit}>
      <input
        className="border rounded-xl px-3 py-2 w-full"
        name="q"
        placeholder="Numéro ou nom de l'article"
        aria-label="Recherche par numéro ou nom d'article"
      />
      <button
        type="submit"
        className="rounded-xl px-4 py-2 bg-black text-white"
      >
        Recherche
      </button>
    </form>
  );
}
