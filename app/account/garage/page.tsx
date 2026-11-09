'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import GalleryOverview from '@/components/product/GalleryOverview';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import {
  Calendar,
  Car,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Gauge,
  ImageIcon,
  Phone,
  Wrench,
} from 'lucide-react';
import { PAGE_SIZE } from '@/utils/app-constants';
import { preloadPhotos } from '@/lib/preload-photos';

const PHONES = [
  { href: 'tel:+33780400612', label: '+33 7 80 40 06 12' },
  { href: 'tel:+33666049553', label: '+33 6 66 04 95 53' },
] as const;

const VISIBLE_PHOTOS = 4;

type CategoryNode = {
  id: number;
  name: string;
  imageUrl: string | null;
};

type WorkCategory = CategoryNode & {
  parent: CategoryNode | null;
};

type Work = {
  id: number;
  description: string;
  images: string[];
  categories: WorkCategory[];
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
  const date = new Date(value);
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = String(date.getUTCFullYear());
  return `${day}-${month}-${year}`;
}

function categoryNode(category: WorkCategory): CategoryNode {
  return { id: category.id, name: category.name, imageUrl: category.imageUrl };
}

function getParentCategories(maintenance: Maintenance) {
  const seen = new Set<number>();
  const parents: CategoryNode[] = [];

  for (const work of maintenance.works) {
    for (const category of work.categories) {
      const parent = category.parent ?? categoryNode(category);
      if (seen.has(parent.id)) continue;
      seen.add(parent.id);
      parents.push(parent);
    }
  }

  return parents;
}

function groupWorkCategories(categories: WorkCategory[]) {
  const groups = new Map<number, { parent: CategoryNode; children: CategoryNode[] }>();

  for (const category of categories) {
    const parent = category.parent ?? categoryNode(category);
    const existing = groups.get(parent.id);

    if (!existing) {
      groups.set(parent.id, {
        parent,
        children: category.parent ? [categoryNode(category)] : [],
      });
      continue;
    }

    if (category.parent) existing.children.push(categoryNode(category));
  }

  return Array.from(groups.values());
}

function formatMileage(mileage: number) {
  const grouped = new Intl.NumberFormat('fr-FR')
    .format(mileage)
    .replace(/[\u202f\u00a0]/g, ' ');
  return `${grouped} km`;
}

function entretienLabel(count: number) {
  return `${count} ${count > 1 ? 'entretiens' : 'entretien'}`;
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

function vehicleTitle(group: CarGroup) {
  return [group.carBrand, group.carNumber]
    .filter(Boolean)
    .join(' - ')
    .toUpperCase();
}

function VehicleCard({
  group,
  expanded = false,
  onClick,
}: {
  group: CarGroup;
  expanded?: boolean;
  onClick: () => void;
}) {
  const Icon = expanded ? ChevronUp : ChevronRight;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      className="relative flex w-full items-center gap-3 overflow-hidden rounded-lg bg-white py-3.5 pr-3 pl-4 text-left shadow-[0_2px_14px_rgba(15,23,42,0.06)] ring-1 ring-black/5 transition-shadow hover:shadow-[0_4px_18px_rgba(15,23,42,0.1)]"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 size-16 bg-[#F53236] [clip-path:polygon(0_0,62%_0,0_62%)]"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-2 pl-8">
        <span className="text-sm leading-tight font-bold text-gray-900 sm:text-[15px]">
          {vehicleTitle(group)}
        </span>
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-red">
          <Wrench className="size-3.5 shrink-0" />
          {entretienLabel(group.maintenances.length)}
        </span>
      </span>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#fff1f3]">
        <Icon className="size-5 text-brand-red" />
      </span>
    </button>
  );
}

function PhotoStrip({
  images,
  onOpen,
}: {
  images: string[];
  onOpen: (index: number) => void;
}) {
  const visible = images.slice(0, VISIBLE_PHOTOS);
  const extra = images.length - VISIBLE_PHOTOS;

  return (
    <div className="grid grid-cols-4 gap-2">
      {visible.map((src, index) => {
        const showMore = extra > 0 && index === visible.length - 1;
        return (
          <button
            key={`${src}-${index}`}
            type="button"
            onClick={() => onOpen(index)}
            className="relative aspect-4/3 overflow-hidden rounded-lg bg-gray-100"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="Photo d'entretien" className="size-full object-cover" />
            {showMore && (
              <span className="absolute right-1 bottom-1 inline-flex items-center gap-0.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                <ImageIcon className="size-3" />+{extra}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function MaintenanceVisit({ maintenance }: { maintenance: Maintenance }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const galleryId = `visit-${maintenance.id}`;
  const images = maintenance.works.flatMap((work) => work.images.filter(Boolean));
  const hasBody = maintenance.works.some(
    (work) =>
      work.description.trim().length > 0 ||
      work.categories.length > 0 ||
      work.images.length > 0,
  );
  const Chevron = open ? ChevronUp : ChevronDown;

  const openOverview = (imageIndex: number) => {
    router.push(`${pathname}?photo=${imageIndex}&gid=${galleryId}`);
  };

  const summary = (
    <>
      <span className="flex w-full items-center gap-3">
        <VisitMeta maintenance={maintenance} />
        {hasBody && <Chevron className="ml-auto size-5 shrink-0 text-brand-red" />}
      </span>
      {!open && <ParentCategories maintenance={maintenance} />}
    </>
  );

  return (
    <article className="overflow-hidden rounded-lg border border-red-100 bg-white shadow-[0_2px_14px_rgba(15,23,42,0.06)]">
      {hasBody ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="flex w-full flex-col gap-1.5 px-3.5 py-3 text-left"
        >
          {summary}
        </button>
      ) : (
        <div className="flex flex-col gap-1.5 px-3.5 py-3">{summary}</div>
      )}

      {open && hasBody && (
        <div className="flex flex-col gap-3 px-3.5 pb-3.5">
          {maintenance.works.map((work) => {
            const interventionLines = getWorkInterventionLines(work.description);
            const partDetailLines = getDescriptionLines(work.description).filter(isPartDetailLine);
            if (
              work.categories.length === 0 &&
              interventionLines.length === 0 &&
              partDetailLines.length === 0
            ) {
              return null;
            }

            return (
              <div key={work.id} className="flex flex-col gap-2">
                {groupWorkCategories(work.categories).map((group) => (
                  <div key={`${work.id}-group-${group.parent.id}`} className="flex flex-col gap-1.5">
                    <CategoryLine category={group.parent} parent />
                    {group.children.map((child) => (
                      <CategoryLine
                        key={`${work.id}-category-${child.id}`}
                        category={child}
                      />
                    ))}
                  </div>
                ))}
                {interventionLines.map((line, lineIndex) => (
                  <p
                    key={`${work.id}-line-${lineIndex}`}
                    className="flex items-start gap-2 text-sm leading-snug font-medium text-gray-900"
                  >
                    <span className="mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full bg-brand-red">
                      <Check className="size-3 text-white" strokeWidth={3} />
                    </span>
                    <span>{line}</span>
                  </p>
                ))}
                {partDetailLines.length > 0 && (
                  <ul className="flex flex-col gap-0.5 pl-7 text-xs text-gray-500">
                    {partDetailLines.map((line, lineIndex) => (
                      <li key={`${work.id}-part-${lineIndex}`}>{line}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}

          {images.length > 0 && <PhotoStrip images={images} onOpen={openOverview} />}
        </div>
      )}

      <GalleryOverview images={images} title="Entretien" galleryId={galleryId} />
    </article>
  );
}

function CategoryLine({
  category,
  parent = false,
}: {
  category: CategoryNode;
  parent?: boolean;
}) {
  return (
    <p
      className={cn(
        'flex items-center gap-2 text-sm leading-snug text-gray-900',
        parent ? 'font-semibold' : 'pl-4 font-medium',
      )}
    >
      {category.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={category.imageUrl}
          alt=""
          width={40}
          height={40}
          className="size-[38px] shrink-0 rounded-sm object-cover"
        />
      ) : null}
      <span>{category.name}</span>
    </p>
  );
}

function VisitMeta({ maintenance }: { maintenance: Maintenance }) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-medium text-black">
      <span className="inline-flex items-center gap-1.5">
        <Calendar className="size-4 shrink-0 text-brand-red" />
        {formatMaintenanceDate(maintenance.performedAt)}
      </span>
      <span aria-hidden className="h-4 w-px shrink-0 bg-gray-300" />
      <span className="inline-flex items-center gap-1.5">
        <Gauge className="size-4 shrink-0 text-brand-red" />
        {formatMileage(maintenance.mileage)}
      </span>
    </span>
  );
}

function ParentCategories({ maintenance }: { maintenance: Maintenance }) {
  const parents = getParentCategories(maintenance);
  if (parents.length === 0) return null;

  return (
    <span className="flex flex-col gap-0.5">
      {parents.map((parent) => (
        <span key={parent.id} className="text-sm leading-snug font-bold text-black">
          {parent.name}
        </span>
      ))}
    </span>
  );
}

function PartnerBanner() {
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-[0_2px_14px_rgba(15,23,42,0.06)] ring-1 ring-black/5">
      <Image
        src="/images/garage/AUTO_CLUB_FR_logo.jpg"
        alt="Auto Club FR, nos partenaires pour la réparation et l'entretien automobile"
        width={1962}
        height={801}
        priority
        className="h-auto w-full"
      />
    </div>
  );
}

function AppointmentButton() {
  return (
    <Link
      href="/account/make-appointment"
      className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-red px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-red/90"
    >
      <Calendar className="size-5 shrink-0" />
      <span>Prendre rendez-vous</span>
    </Link>
  );
}

function ContactCard() {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-red-100 bg-[#fff6f6] px-2.5 py-3 shadow-[0_2px_14px_rgba(15,23,42,0.04)] sm:gap-3 sm:px-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-red text-white">
        <Phone className="size-4" />
      </span>
      <span className="h-8 w-px shrink-0 bg-red-200" />
      <p className="min-w-0 flex-1 text-xs leading-snug text-gray-800 sm:text-sm">
        Pour prendre rendez-vous, veuillez nous contacter :
      </p>
      <div className="flex shrink-0 flex-col gap-1">
        {PHONES.map((phone) => (
          <a
            key={phone.href}
            href={phone.href}
            className="inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap text-brand-red sm:text-sm"
          >
            <Phone className="size-3 shrink-0" />
            {phone.label}
          </a>
        ))}
      </div>
    </div>
  );
}

function GarageHistory({ maintenances }: { maintenances: Maintenance[] }) {
  const [page, setPage] = useState(1);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const carGroups = groupMaintenancesByCar(maintenances);
  const selected = carGroups.find((group) => group.key === selectedKey) ?? null;
  const totalPages = Math.ceil(carGroups.length / PAGE_SIZE);
  const paginated = carGroups.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openCar = (key: string) => {
    setSelectedKey(key);
    document.getElementById('page-scroll')?.scrollTo({ top: 0 });
  };

  const closeCar = () => {
    setSelectedKey(null);
    document.getElementById('page-scroll')?.scrollTo({ top: 0 });
  };

  if (selected) {
    return (
      <div className="flex flex-col gap-4">
        <button type="button" onClick={closeCar} className="flex items-center gap-3 text-left">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white shadow-sm">
            <ChevronLeft className="size-5 text-gray-800" />
          </span>
          <span className="min-w-0">
            <span className="block text-lg leading-tight font-bold text-gray-900">Mon garage</span>
            <span className="block text-sm text-gray-500">
              Historique d&apos;entretien de votre véhicule
            </span>
          </span>
        </button>

        <VehicleCard group={selected} expanded onClick={closeCar} />

        <AppointmentButton />

        <div className="flex flex-col gap-3">
          {selected.maintenances.map((maintenance) => (
            <MaintenanceVisit key={maintenance.id} maintenance={maintenance} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PartnerBanner />
      <ContactCard />

      <div className="flex flex-col items-center gap-2 px-2 pt-1 text-center">
        <span className="h-1 w-10 rounded-full bg-brand-red" />
        <h1 className="text-lg leading-tight font-bold text-gray-900">
          Historique d&apos;entretien de votre véhicule
        </h1>
        <p className="text-sm text-gray-500">
          Sélectionnez un véhicule pour voir l&apos;historique des entretiens.
        </p>
      </div>

      {carGroups.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg bg-white p-10 text-center shadow-sm ring-1 ring-black/5">
          <Car className="size-10 text-gray-300" />
          <p className="text-sm text-gray-500">Aucun entretien enregistré pour le moment.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            {paginated.map((group) => (
              <VehicleCard key={group.key} group={group} onClick={() => openCar(group.key)} />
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
                  className="rounded-lg border border-gray-200 p-1.5 text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="size-4" />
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
                      <span key={`ellipsis-${idx}`} className="px-1 text-sm text-gray-400">
                        …
                      </span>
                    ) : (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPage(p)}
                        className={cn(
                          'h-8 min-w-8 rounded-lg border text-xs font-medium transition-colors',
                          page === p
                            ? 'border-brand-red bg-brand-red text-white'
                            : 'border-gray-200 text-gray-700 hover:bg-gray-100',
                        )}
                      >
                        {p}
                      </button>
                    ),
                  )}

                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="rounded-lg border border-gray-200 p-1.5 text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function GaragePage() {
  const [maintenances, setMaintenances] = useState<Maintenance[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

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
        <Spinner className="size-8 text-brand-red" />
      </div>
    );
  }

  if (err) {
    return (
      <div className="flex h-40 items-center justify-center">
        <p className="text-sm text-red-600">{err}</p>
      </div>
    );
  }

  return <GarageHistory maintenances={maintenances} />;
}
