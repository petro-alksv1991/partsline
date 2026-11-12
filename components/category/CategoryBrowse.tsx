'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useVehicle } from '@/context/VehicleContext';
import CategoryProducts from '@/components/category/CategoryProducts';
import CategoryScheme, { type CategorySchemeData } from '@/components/category/CategoryScheme';
import type { ManufacturerMark } from '@/lib/manufacturer-match';

interface Subcategory {
  slug: string;
  name: string;
  description?: string | null;
  image?: string | null;
}

const NO_CODES: string[] = [];

interface Props {
  slug: string;
  sub: string;
  currentPage: number;
  subcategories?: Subcategory[];
  manufacturers: ManufacturerMark[];
}

export default function CategoryBrowse({
  slug,
  sub,
  currentPage,
  subcategories,
  manufacturers,
}: Props) {
  const router = useRouter();
  const { selectedVehicle, hydrated } = useVehicle();
  const [schemes, setSchemes] = useState<CategorySchemeData[]>([]);
  const [selectedMarker, setSelectedMarker] = useState<{ key: string; codeNorms: string[] } | null>(null);
  const carName = selectedVehicle?.carName?.trim() ?? '';

  useEffect(() => {
    if (!hydrated) return;
    if (!carName) {
      setSchemes([]);
      return;
    }

    setSchemes([]);

    const params = new URLSearchParams({ slug, carName });
    if (sub) params.set('sub', sub);

    let ignore = false;
    fetch(`/api/category/scheme?${params}`)
      .then((response) => response.json())
      .then((data: { ok?: boolean; schemes?: CategorySchemeData[] }) => {
        if (ignore) return;
        setSchemes(data.ok && Array.isArray(data.schemes) ? data.schemes : []);
      })
      .catch(() => {
        if (!ignore) setSchemes([]);
      });

    return () => {
      ignore = true;
    };
  }, [hydrated, carName, slug, sub]);

  useEffect(() => {
    setSelectedMarker(null);
  }, [slug, sub, carName]);

  function resetPage() {
    if (currentPage <= 1) return;
    const params = new URLSearchParams();
    if (sub) params.set('sub', sub);
    const query = params.toString();
    router.push(`/category/${slug}${query ? `?${query}` : ''}`);
  }

  function selectMarker(key: string, codeNorms: string[]) {
    setSelectedMarker((current) => (current?.key === key ? current : { key, codeNorms }));
    resetPage();
  }

  function clearMarker(key: string) {
    setSelectedMarker((current) => (current?.key === key ? null : current));
    resetPage();
  }

  return (
    <div className="min-w-0 space-y-8 md:col-span-9">
      {schemes.length > 0 && (
        <CategoryScheme
          schemes={schemes}
          selectedKey={selectedMarker?.key ?? null}
          onSelect={selectMarker}
          onClear={clearMarker}
        />
      )}
      <CategoryProducts
        slug={slug}
        sub={sub}
        currentPage={currentPage}
        subcategories={subcategories}
        manufacturers={manufacturers}
        columnClassName="w-full"
        codeNorms={selectedMarker?.codeNorms ?? NO_CODES}
      />
    </div>
  );
}
