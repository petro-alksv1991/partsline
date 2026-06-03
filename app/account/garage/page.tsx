"use client";

import { useEffect, useState } from "react";
import { Car, Wrench, Calendar, Gauge } from "lucide-react";

type Work = {
  id: number;
  description: string;
  images: string[];
};

type Maintenance = {
  id: number;
  performedAt: string;
  mileage: number;
  carNumber: string;
  carBrand: string | null;
  works: Work[];
};

export default function GaragePage() {
  const [maintenances, setMaintenances] = useState<Maintenance[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/garage/maintenances", { cache: "no-store" });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || "Erreur serveur");
        setMaintenances(data?.maintenances || []);
      } catch (e: unknown) {
        setErr((e as Error)?.message || "Server error");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex h-40 items-center justify-center">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (err) {
    return (
      <div className="flex h-40 items-center justify-center">
        <p className="text-red-600 text-sm">{err}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Mon garage</h2>

      {maintenances.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-10 flex flex-col items-center gap-3 text-center">
          <Car className="w-10 h-10 text-gray-300" />
          <p className="text-gray-500 text-sm">Aucun entretien enregistré pour le moment.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {maintenances.map((m) => (
            <div
              key={m.id}
              className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden"
            >
              {/* Header */}
              <div className="px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                    <Car className="w-4 h-4 text-blue-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900 text-sm">
                      {m.carBrand ? `${m.carBrand} · ` : ""}
                      <span className="font-bold uppercase tracking-wide">{m.carNumber}</span>
                    </p>
                    <div className="flex items-center gap-3 mt-0.5 text-xs text-gray-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(m.performedAt).toLocaleDateString("fr-FR", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                      <span className="flex items-center gap-1">
                        <Gauge className="w-3.5 h-3.5" />
                        {m.mileage.toLocaleString("fr-FR")} km
                      </span>
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-50 text-green-700 border border-green-200 text-xs font-medium">
                  <Wrench className="w-3 h-3" />
                  {m.works.length} travail{m.works.length !== 1 ? "x" : ""}
                </span>
              </div>

              {/* Works */}
              <div className="divide-y divide-gray-100">
                {m.works.map((w) => (
                  <div key={w.id} className="px-5 py-4 space-y-3">
                    <p className="text-sm text-gray-800">{w.description}</p>

                    {w.images.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {w.images.map((img, idx) => (
                          <a
                            key={idx}
                            href={img}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block"
                          >
                            <img
                              src={img}
                              alt={`Photo ${idx + 1}`}
                              className="w-24 h-24 object-cover rounded-lg border border-gray-200 hover:opacity-90 transition-opacity cursor-pointer"
                            />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
