'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import GalleryOverview from '@/components/product/GalleryOverview';
import {
  Car,
  Calendar,
  Gauge,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
  Info,
  Phone,
} from 'lucide-react';
import { PAGE_SIZE } from '@/utils/app-constants';
import { DateTimeUtils } from '@/utils/common/date-time.utils';
import { preloadPhotos } from '@/lib/preload-photos';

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
  key: string;
  carNumber: string;
  carBrand: string | null;
  maintenances: Maintenance[];
};

function getDescriptionLines(description: string) {
  return description
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function isPartDetailLine(line: string) {
  return /^(référence|reference|garantie|ref\.?)\s*:/i.test(line);
}

function getWorkInterventionLines(description: string) {
  const lines = getDescriptionLines(description).filter((line) => !isPartDetailLine(line));
  return lines.length > 0 ? lines : getDescriptionLines(description);
}

function formatMaintenanceDate(value: string) {
  return DateTimeUtils.formatDate(value);
}

function groupMaintenancesByCar(maintenances: Maintenance[]): CarGroup[] {
  const map = new Map<string, CarGroup>();

  for (const maintenance of maintenances) {
    const key = maintenance.carNumber.trim().toUpperCase();
    const existing = map.get(key);

    if (existing) {
      existing.maintenances.push(maintenance);
      if (!existing.carBrand && maintenance.carBrand) {
        existing.carBrand = maintenance.carBrand;
      }
      continue;
    }

    map.set(key, {
      key,
      carNumber: maintenance.carNumber,
      carBrand: maintenance.carBrand,
      maintenances: [maintenance],
    });
  }

  return Array.from(map.values()).map((group) => ({
    ...group,
    maintenances: [...group.maintenances].sort(
      (a, b) => new Date(b.performedAt).getTime() - new Date(a.performedAt).getTime(),
    ),
  }));
}

function MaintenanceWorkItem({ work }: { work: Work }) {
  const router = useRouter();
  const pathname = usePathname();
  const interventionLines = getWorkInterventionLines(work.description);
  const partDetailLines = getDescriptionLines(work.description).filter(isPartDetailLine);
  const galleryId = `work-${work.id}`;

  const openOverView = (imageIndex: number) => {
    router.push(`${pathname}?photo=${imageIndex}&gid=${galleryId}`);
  };

  return (
    <li className="rounded-xl border border-gray-100 bg-white p-3 sm:p-4">
      <ul className="flex flex-col gap-2">
        {interventionLines.map((line, lineIndex) => (
          <li
            key={`${work.id}-line-${lineIndex}`}
            className="flex items-start gap-2.5 text-sm text-gray-800"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-red-500" />
            <span className="leading-relaxed">{line}</span>
          </li>
        ))}
      </ul>

      {partDetailLines.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1 pl-6 text-xs text-gray-600">
          {partDetailLines.map((line, lineIndex) => (
            <li key={`${work.id}-part-${lineIndex}`}>{line}</li>
          ))}
        </ul>
      )}

      {work.images.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-3">
          {work.images.map((image, imageIndex) => (
            <button
              type="button"
              key={`${work.id}-img-${imageIndex}`}
              onClick={() => openOverView(imageIndex)}
              className="block shrink-0 overflow-hidden rounded-lg border border-gray-200 transition-opacity hover:opacity-90"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image}
                alt="Pièce"
                className="size-20 cursor-zoom-in object-cover sm:size-24"
              />
            </button>
          ))}
        </div>
      )}
      <GalleryOverview images={work.images} title="Pièce" galleryId={galleryId} />
    </li>
  );
}

function MaintenanceVisit({ maintenance }: { maintenance: Maintenance }) {
  return (
    <article className="border-t border-gray-100">
      <div className="flex flex-wrap items-center gap-2 bg-gray-50 px-4 py-3 sm:px-5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
          <Calendar className="size-3.5 shrink-0" />
          {formatMaintenanceDate(maintenance.performedAt)}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
          <Gauge className="size-3.5 shrink-0" />
          {maintenance.mileage} km
        </span>
      </div>

      {maintenance.works.length > 0 ? (
        <div className="px-4 py-4 sm:px-5">
          <ul className="flex flex-col gap-3">
            {maintenance.works.map((work) => (
              <MaintenanceWorkItem key={work.id} work={work} />
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  );
}

function CarGroupCard({
  group,
  isOpen,
  onToggle,
}: {
  group: CarGroup;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const vehicleTitle = [group.carBrand?.toUpperCase(), group.carNumber.toUpperCase()]
    .filter(Boolean)
    .join(' - ');

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-gray-50 sm:px-5"
      >
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-red-50">
          <Car className="size-4 text-red-500" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-gray-900 sm:text-base">{vehicleTitle}</p>
          <p className="mt-0.5 text-xs text-gray-500">
            {group.maintenances.length}{' '}
            {group.maintenances.length > 1 ? 'entretiens' : 'entretien'}
          </p>
        </div>
        <ChevronDown
          className={`size-4 shrink-0 text-gray-400 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div>
          {group.maintenances.map((maintenance) => (
            <MaintenanceVisit key={maintenance.id} maintenance={maintenance} />
          ))}

          <footer className="border-t border-gray-100 px-4 py-4 sm:px-5">
            <div className="flex items-start gap-3 rounded-xl border border-gray-100 bg-gray-50 px-4 py-3">
              <Info className="mt-0.5 size-4 shrink-0 text-gray-400" />
              <div className="text-sm leading-relaxed text-gray-600">
                <p>
                  Merci de votre confiance. Nous restons à votre disposition pour tout
                  renseignement.
                </p>
                <p className="mt-1 font-semibold text-red-600">L&apos;équipe AUTO CLUB FR</p>
              </div>
            </div>
          </footer>
        </div>
      )}
    </div>
  );
}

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
        const list: Maintenance[] = data?.maintenances || [];
        preloadPhotos(
          list.flatMap((maintenance) => maintenance.works.flatMap((work) => work.images)),
        );
        setMaintenances(list);

        const groups = groupMaintenancesByCar(list);
        if (groups.length === 1) {
          setOpenCars(new Set([groups[0].key]));
        }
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

  const carGroups = groupMaintenancesByCar(maintenances);
  const totalPages = Math.ceil(carGroups.length / PAGE_SIZE);
  const paginated = carGroups.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const toggleCar = (key: string) => {
    setOpenCars((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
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
        <div className="space-y-3 text-sm leading-relaxed">
          <p className="font-bold text-gray-900">
            Nos partenaires pour la réparation et l&apos;entretien automobile AUTO CLUB FR
          </p>
          <p className="text-gray-700">Pour prendre rendez-vous, veuillez nous contacter :</p>
          <div className="flex flex-col items-center gap-1">
            <a
              href="tel:+33780400612"
              className="inline-flex items-center gap-2 font-bold text-gray-900"
            >
              <Phone className="size-4 text-red-500" />
              +33 7 80 40 06 12
            </a>
            <a
              href="tel:+33666049553"
              className="inline-flex items-center gap-2 font-bold text-gray-900"
            >
              <Phone className="size-4 text-red-500" />
              +33 6 66 04 95 53
            </a>
          </div>
          <hr className="border-gray-200" />
          <p className="pt-1 font-bold text-gray-900">
            Historique d&apos;entretien de votre véhicule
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
          <div className="space-y-4">
            {paginated.map((group) => (
              <CarGroupCard
                key={group.key}
                group={group}
                isOpen={openCars.has(group.key)}
                onToggle={() => toggleCar(group.key)}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-1">
              <p className="text-xs text-gray-500">
                {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, carGroups.length)} sur{' '}
                {carGroups.length}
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
                    ),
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
