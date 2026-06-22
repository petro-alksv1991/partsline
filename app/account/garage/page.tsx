'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { Car, Calendar, Gauge, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react';
import { PAGE_SIZE } from '@/utils/app-constants';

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

type CarGroup = {
  carNumber: string;
  carBrand: string | null;
  maintenances: Maintenance[];
};

export default function GaragePage() {
  const [maintenances, setMaintenances] = useState<Maintenance[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [openCars, setOpenCars] = useState<Set<string>>(new Set());

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/garage/maintenances', { cache: 'no-store' });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || 'Erreur serveur');
        setMaintenances(data?.maintenances || []);
      } catch (e: unknown) {
        setErr((e as Error)?.message || 'Server error');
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

  // Group by carNumber
  const carGroupMap = new Map<string, CarGroup>();
  for (const m of maintenances) {
    const key = m.carNumber.toUpperCase();
    if (!carGroupMap.has(key)) {
      carGroupMap.set(key, { carNumber: m.carNumber, carBrand: m.carBrand, maintenances: [] });
    }
    carGroupMap.get(key)!.maintenances.push(m);
  }
  const carGroups = Array.from(carGroupMap.values());

  const totalPages = Math.ceil(carGroups.length / PAGE_SIZE);
  const paginated = carGroups.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const toggleCar = (carNumber: string) => {
    setOpenCars((prev) => {
      const next = new Set(prev);
      if (next.has(carNumber)) {
        next.delete(carNumber);
      } else {
        next.add(carNumber);
      }
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <div className="text-center space-y-4 mb-2">
        <div className="flex justify-center">
          <Image
            src="/images/garage/AUTO_CLUB_FR_logo.png"
            alt="Auto Club FR"
            width={360}
            height={108}
            className="h-20 sm:h-28 w-auto max-w-[min(100%,360px)] object-contain"
          />
        </div>
        <div className="space-y-2 text-sm text-gray-700 leading-relaxed">
          <p>
            Nos partenaires pour la réparation et l&apos;entretien automobile AUTO CLUB FR
          </p>
          <p>Pour prendre rendez-vous, veuillez nous contacter :</p>
          <div className="space-y-1">
            <p>+33 7 80 40 06 12</p>
            <p>+33 6 66 04 95 53</p>
          </div>
          <p className="pt-1 font-medium text-gray-900">
            Historique d&apos;entretien de votre véhicule :
          </p>
        </div>
      </div>

      {carGroups.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-10 flex flex-col items-center gap-3 text-center">
          <Car className="w-10 h-10 text-gray-300" />
          <p className="text-gray-500 text-sm">Aucun entretien enregistré pour le moment.</p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {paginated.map((group) => {
              const key = group.carNumber.toUpperCase();
              const isOpen = openCars.has(key);
              return (
                <div
                  key={key}
                  className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden"
                >
                  {/* Accordion header */}
                  <button
                    type="button"
                    onClick={() => toggleCar(key)}
                    className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-gray-50 active:bg-gray-100 transition-colors"
                  >
                    <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                      <Car className="w-4 h-4 text-blue-600" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-gray-900 text-sm truncate">
                        {group.carBrand ? `${group.carBrand} · ` : ''}
                        <span className="uppercase tracking-wide">{group.carNumber}</span>
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {/* Accordion body */}
                  {isOpen && (
                    <div className="border-t border-gray-100">
                      {group.maintenances.map((m, idx) => (
                        <div
                          key={m.id}
                          className={idx > 0 ? 'border-t border-gray-100' : ''}
                        >
                          {/* Maintenance meta */}
                          <div className="px-4 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 bg-gray-50">
                            <span className="flex items-center gap-1 text-xs text-gray-500">
                              <Calendar className="w-3 h-3 shrink-0" />
                              {new Date(m.performedAt).toLocaleString('uk-UA', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            <span className="flex items-center gap-1 text-xs text-gray-500">
                              <Gauge className="w-3 h-3 shrink-0" />
                              {m.mileage.toLocaleString('fr-FR')} km
                            </span>
                          </div>

                          {/* Works */}
                          <div className="divide-y divide-gray-100">
                            {m.works.map((w) => (
                              <div key={w.id} className="px-4 py-3 space-y-2">
                                <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">
                                  {w.description}
                                </p>
                                {w.images.length > 0 && (
                                  <div className="flex flex-wrap gap-2">
                                    {w.images.map((img, i) => (
                                      <a
                                        key={i}
                                        href={img}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="block shrink-0 rounded-lg overflow-hidden hover:opacity-90 transition-opacity"
                                      >
                                        <img
                                          src={img}
                                          alt={`Photo ${i + 1}`}
                                          className="w-20 h-20 sm:w-24 sm:h-24 object-cover rounded-lg border border-gray-200"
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
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-1">
              <p className="text-xs text-gray-500">
                {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, carGroups.length)}{' '}
                sur {carGroups.length}
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 active:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
                  .reduce<(number | '…')[]>((acc, p, idx, arr) => {
                    if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('…');
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, idx) =>
                    p === '…' ? (
                      <span key={`ellipsis-${idx}`} className="px-1 text-gray-400 text-sm">
                        …
                      </span>
                    ) : (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPage(p)}
                        className={`min-w-[32px] h-8 rounded-lg text-xs font-medium border transition-colors ${
                          page === p
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'border-gray-200 text-gray-700 hover:bg-gray-100 active:bg-gray-200'
                        }`}
                      >
                        {p}
                      </button>
                    )
                  )}

                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 active:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
