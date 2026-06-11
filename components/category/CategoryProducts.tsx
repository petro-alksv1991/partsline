'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useVehicle } from '@/context/VehicleContext';
import { VehicleSearchWidget } from '@/components/search/VehicleSearchForms';
import AddToCartWithQty from '@/components/cart/AddToCartWithQty';
import InStock from '@/components/category/InStock';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';

interface ProductDTO {
  id:            number;
  slug:          string;
  title:         string;
  code:          string | null;
  description:   string | null;
  price:         number;
  quantityStore: number;
  quantityStock: number;
  images:        { url: string }[];
}

interface ApiResponse {
  ok:          boolean;
  products:    ProductDTO[];
  totalCount:  number;
  totalPages:  number;
  currentPage: number;
  filtered?:   boolean;
}

interface Subcategory {
  slug:   string;
  name:   string;
  image?: string | null;
}

interface Props {
  slug:           string;
  sub:            string;
  currentPage:    number;
  subcategories?: Subcategory[];
}

export default function CategoryProducts({ slug, sub, currentPage, subcategories }: Props) {
  const { selectedVehicle } = useVehicle();
  const [data, setData]         = useState<ApiResponse | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);

  useEffect(() => {
    if (!sub) return; // index view — pas de chargement de produits sans sous-catégorie

    setLoading(true);
    setError(null);

    const params = new URLSearchParams({ slug, page: String(currentPage) });
    params.set('sub', sub);
    if (selectedVehicle?.kTypeNumber) params.set('ktype', String(selectedVehicle.kTypeNumber));

    fetch(`/api/category/products?${params}`)
      .then(r => r.json())
      .then((d: ApiResponse) => {
        if (d.ok) setData(d);
        else      setError("Erreur lors du chargement des produits.");
      })
      .catch(() => setError("Erreur de connexion au serveur."))
      .finally(() => setLoading(false));
  }, [slug, sub, currentPage, selectedVehicle?.kTypeNumber]);

  function buildHref(page: number) {
    const sp = new URLSearchParams();
    if (sub)    sp.set('sub', sub);
    if (page > 1) sp.set('page', String(page));
    const qs = sp.toString();
    return `/category/${slug}${qs ? `?${qs}` : ''}`;
  }

  function getPageNumbers(totalPages: number, page: number): (number | 'ellipsis')[] {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const pages: (number | 'ellipsis')[] = [1];
    if (page > 3) pages.push('ellipsis');
    for (let p = Math.max(2, page - 1); p <= Math.min(totalPages - 1, page + 1); p++) pages.push(p);
    if (page < totalPages - 2) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  }

  // Index view — no subcategory selected
  if (!sub) {
    return (
      <div className="md:col-span-9">
        <div className="mb-6">
          <VehicleSearchWidget />
        </div>
        {subcategories && subcategories.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {subcategories.map(child => (
              <Link
                key={child.slug}
                href={`/category/${slug}?sub=${child.slug}`}
                className="group border rounded-2xl p-4 hover:border-orange-500 transition-colors"
              >
                {child.image && (
                  <div className="relative h-28 mb-3 rounded-lg overflow-hidden bg-gray-100">
                    <Image src={child.image} alt={child.name} fill style={{ objectFit: 'contain' }} sizes="(min-width: 1024px) 33vw, 50vw" />
                  </div>
                )}
                <span className="text-sm font-semibold text-gray-900 group-hover:text-orange-600 transition-colors">
                  {child.name}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 text-sm">Sélectionnez une sous-catégorie dans le menu.</p>
        )}
      </div>
    );
  }

  return (
    <div className="md:col-span-9">
      <div className="mb-6">
        <VehicleSearchWidget />
      </div>

      {loading && (
        <div className="py-16 text-center text-gray-400 animate-pulse">
          Chargement des produits…
        </div>
      )}

      {!loading && error && (
        <div className="py-10 text-center text-red-600">{error}</div>
      )}

      {!loading && data && (
        <>
          <div className="flex items-center gap-3 text-sm text-gray-600">
            <span>Nombre d'articles trouvés :</span>
            <span className="font-semibold">{data.totalCount}</span>
            {selectedVehicle && data.filtered !== false && (
              <span className="text-orange-600 font-medium">
                — compatibles avec votre véhicule
              </span>
            )}
          </div>

          {selectedVehicle && data.filtered === false && (
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-4 py-2 text-sm text-amber-800">
              <svg className="w-4 h-4 shrink-0 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M12 2a10 10 0 100 20 10 10 0 000-20z" />
              </svg>
              Aucune pièce compatible trouvée pour votre véhicule — affichage de tous les articles disponibles
            </div>
          )}

          {data.products.length === 0 ? (
            <div className="mt-10 py-10 text-center text-gray-500">
              {selectedVehicle
                ? "Aucun article compatible avec ce véhicule en stock."
                : "Aucun article dans cette catégorie."}
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              {data.products.map((p, index) => (
                <article
                  key={p.id}
                  className="grid gap-4 rounded-2xl border p-4 md:grid-cols-[160px_1fr_220px]"
                >
                  <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded bg-gray-100">
                    <Link href={`/product/${p.slug}`} className="h-full w-full">
                      {p.images.length > 0 ? (
                        <Image
                          src={p.images[0].url}
                          alt={p.title}
                          fill
                          sizes="(min-width: 768px) 160px, 100vw"
                          priority={index === 0}
                        />
                      ) : (
                        <span className="text-sm text-gray-400">Photo indisponible</span>
                      )}
                    </Link>
                  </div>

                  <div>
                    {p.code && (
                      <div className="text-sm text-gray-600">
                        Code: <b>{p.code}</b>
                      </div>
                    )}
                    <Link href={`/product/${p.slug}`} className="text-base font-semibold hover:underline">
                      <h3 className="mt-1 text-lg font-semibold">{p.title}</h3>
                    </Link>
                    {p.description && (
                      <p className="mt-2 text-sm text-gray-600 line-clamp-2 break-words">
                        {p.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col justify-between h-full">
                    <div className="text-right">
                      <div className="text-2xl font-semibold">{p.price} €</div>
                    </div>

                    <div className="mt-3 flex flex-col items-end gap-1 md:flex-row md:items-center md:justify-end md:gap-3">
                      {(p.quantityStock > 0 || p.quantityStore > 0) && (
                        <InStock
                          quantityStock={p.quantityStock}
                          quantityStore={p.quantityStore}
                        />
                      )}
                      {p.quantityStore === 0 && p.quantityStock === 0 && (
                        <div className="flex flex-col items-end gap-1">
                          <span className="inline-flex items-center rounded-full bg-red-100 px-3 py-1 text-xs text-red-800">
                            Fabriqué sur commande.
                          </span>
                          <span className="inline-flex items-center px-3 text-xs text-red-800">
                            Livraison sous 5 à 10 jours.
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-start md:justify-end md:pr-12">
                      <AddToCartWithQty
                        product={{
                          id:          String(p.id),
                          title:       p.title,
                          price:       p.price,
                          image:       p.images[0]?.url,
                          description: p.description ?? undefined,
                          quantity:    p.quantityStore,
                        }}
                      />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {data.totalPages > 1 && (
            <Pagination className="mt-8">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href={buildHref(currentPage - 1)}
                    aria-disabled={currentPage === 1}
                    className={currentPage === 1 ? 'pointer-events-none opacity-50' : ''}
                    text="Précédent"
                  />
                </PaginationItem>

                {getPageNumbers(data.totalPages, currentPage).map((pg, i) =>
                  pg === 'ellipsis' ? (
                    <PaginationItem key={`ellipsis-${i}`}>
                      <PaginationEllipsis />
                    </PaginationItem>
                  ) : (
                    <PaginationItem key={pg}>
                      <PaginationLink href={buildHref(pg)} isActive={pg === currentPage}>
                        {pg}
                      </PaginationLink>
                    </PaginationItem>
                  ),
                )}

                <PaginationItem>
                  <PaginationNext
                    href={buildHref(currentPage + 1)}
                    aria-disabled={currentPage === data.totalPages}
                    className={currentPage === data.totalPages ? 'pointer-events-none opacity-50' : ''}
                    text="Suivant"
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          )}
        </>
      )}
    </div>
  );
}
