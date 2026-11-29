'use client';

import { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useVehicle } from '@/context/VehicleContext';
import AddToCartButton from '@/components/cart/AddToCartButton';
import AddToCartWithQty from '@/components/cart/AddToCartWithQty';
import InStock from '@/components/category/InStock';
import ProductSideIcon from '@/components/product/ProductSideIcon';
import {
  createManufacturerMatcher,
  type ManufacturerMark,
} from '@/lib/manufacturer-match';
import { cn } from '@/lib/utils';
import { ChevronRight, ShoppingCart } from 'lucide-react';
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
  side:          string | null;
  images:        { url: string }[];
  brand:         string | null;
  compatibilityUncertain?: boolean; // score=0 : OEM lié au véhicule mais famille moteur différente
}

// Variante de freinage (essieu + Ø disque/taille) — présent seulement si le flag serveur est actif.
interface BrakeVariant {
  key:   string;
  axle:  'AV' | 'AR' | null;
  disc:  number | null;
  size:  string | null;
  label: string;
  productIds: number[];
}

interface ApiResponse {
  ok:          boolean;
  pending?:    boolean;
  products:    ProductDTO[];
  totalCount:  number;
  totalPages:  number;
  currentPage: number;
  variants?:   BrakeVariant[]; // facette freinage (optionnelle)
}

interface Subcategory {
  slug:        string;
  name:        string;
  description?: string | null;
  image?:      string | null;
}

interface Props {
  slug:           string;
  sub:            string;
  currentPage:    number;
  subcategories?: Subcategory[];
  manufacturers?: ManufacturerMark[];
  columnClassName?: string;
  codeNorms?: string[];
}

const ORANGE = '#FF6B00';

function ManufacturerLogo({
  title,
  description,
  findManufacturer,
  className,
}: {
  title: string;
  description?: string | null;
  findManufacturer: (title?: string | null, description?: string | null) => ManufacturerMark | null;
  className?: string;
}) {
  const manufacturer = findManufacturer(title, description);
  const image = manufacturer?.image?.trim();
  if (!image) return null;
  return (
    <span className={cn('relative block w-full shrink-0', className)}>
      <Image
        src={image}
        alt={manufacturer?.name ?? ''}
        fill
        sizes="160px"
        className="object-contain object-left"
      />
    </span>
  );
}

export default function CategoryProducts({
  slug,
  sub,
  currentPage,
  subcategories,
  manufacturers = [],
  columnClassName = 'md:col-span-9',
  codeNorms = [],
}: Props) {
  const findManufacturer = useMemo(
    () => createManufacturerMatcher(manufacturers),
    [manufacturers],
  );
  const { selectedVehicle, hydrated } = useVehicle();
  const [data, setData]         = useState<ApiResponse | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [sortOrder,     setSortOrder]     = useState<'none' | 'asc' | 'desc'>('none');
  const [brandFilters,  setBrandFilters]  = useState<string[]>([]);
  const [brandsOpen,       setBrandsOpen]       = useState(false);
  const [mobileSortOpen,   setMobileSortOpen]   = useState(false);
  const [desktopBrandsOpen, setDesktopBrandsOpen] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState<string | null>(null); // filtre variante freinage (serveur)

  const codeNormKey = codeNorms.join('\n');

  useEffect(() => { setSelectedVariant(null); }, [sub, selectedVehicle?.kTypeNumber]);

  useEffect(() => {
    if (!sub) return;
    
    if (!hydrated) return;
    let ignore = false;


    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSortOrder('none');
    setBrandFilters([]);
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({ slug, page: String(currentPage) });
    params.set('sub', sub);
    if (selectedVehicle?.kTypeNumber) params.set('ktype', String(selectedVehicle.kTypeNumber));
    if (selectedVariant) params.set('variant', selectedVariant);
    for (const code of codeNorms) params.append('codeNorm', code);

    async function load() {
      while (!ignore) {
        try {
          const r = await fetch(`/api/category/products?${params}`);
          const d = await r.json() as ApiResponse;
          if (ignore) return;
          if (d.pending) {
            await new Promise(resolve => setTimeout(resolve, 2000));
            if (ignore) return;
            continue;
          }
          if (d.ok) setData(d);
          else setError("Erreur lors du chargement des produits.");
          setLoading(false);
          return;
        } catch {
          if (!ignore) {
            setError("Erreur de connexion au serveur.");
            setLoading(false);
          }
          return;
        }
      }
    }
    void load();
    return () => { ignore = true; };
  }, [slug, sub, currentPage, selectedVehicle?.kTypeNumber, selectedVariant, hydrated, codeNormKey]);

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

  const activeSub = subcategories?.find(s => s.slug === sub);

  if (!sub) {
    return (
      <div className={`min-w-0 ${columnClassName}`}>
        {subcategories && subcategories.length > 0 ? (
          <>
            {/* Mobile: list with thumbnail, name, chevron — uniform row size */}
            <div className="md:hidden divide-y border-y border-gray-200">
              {subcategories.map(child => (
                <Link
                  key={child.slug}
                  href={`/category/${slug}?sub=${child.slug}`}
                  className="flex min-h-20 items-center gap-4 py-4 active:bg-gray-50"
                >
                  <div className="flex w-16 shrink-0 flex-col items-center">
                    <ManufacturerLogo
                      title={child.name}
                      description={child.description}
                      findManufacturer={findManufacturer}
                      className="h-8"
                    />
                    <div className={`relative h-16 w-full overflow-hidden ${child.image ? "bg-white" : "bg-gray-100"}`}>
                      {child.image && (
                        <Image
                          src={child.image}
                          alt={child.name}
                          fill
                          sizes="64px"
                          className="object-contain"
                        />
                      )}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-gray-900">
                      {child.name}
                    </span>
                    {child.description && (
                      <span className="mt-0.5 block text-sm text-gray-600 line-clamp-2">
                        {child.description}
                      </span>
                    )}
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-gray-300" />
                </Link>
              ))}
            </div>

            {/* Desktop: same card layout as home — image on top, title below */}
            <div className="hidden md:grid gap-4 md:gap-6 md:grid-cols-2 lg:grid-cols-3">
              {subcategories.map((child, index) => (
                <Link
                  key={child.slug}
                  href={`/category/${slug}?sub=${child.slug}`}
                  className="group rounded-2xl border bg-white p-4 transition-colors hover:border-orange-500"
                >
                  <ManufacturerLogo
                    title={child.name}
                    description={child.description}
                    findManufacturer={findManufacturer}
                    className="mb-2 h-12 w-40"
                  />
                  <div className={`mb-3 relative h-40 rounded-lg overflow-hidden ${child.image ? "bg-white" : "bg-gray-100"}`}>
                    {child.image && (
                      <Image
                        src={child.image}
                        alt={child.name}
                        fill
                        priority={index === 0}
                        sizes="(min-width: 1024px) 25vw, 50vw"
                        style={{ objectFit: "fill" }}
                      />
                    )}
                  </div>
                  <h3 className="text-orange-600 font-semibold uppercase text-sm group-hover:underline">
                    {child.name}
                  </h3>
                </Link>
              ))}
            </div>
          </>
        ) : (
          <p className="text-gray-500 text-sm">Sélectionnez une sous-catégorie dans le menu.</p>
        )}
      </div>
    );
  }

  const allBrands = data
    ? [...new Set(data.products.map(p => p.brand).filter((b): b is string => b !== null))].sort()
    : [];

  const sortedProducts = (() => {
    if (!data) return [];
    const list = brandFilters.length > 0
      ? data.products.filter(p => p.brand !== null && brandFilters.includes(p.brand))
      : data.products;
    if (sortOrder === 'none') return list;
    // Привиди (0 € або без складу) завжди в кінці, незалежно від напряму сортування ціни —
    // інакше сортування «ціна зростає» виштовхнуло б плейсхолдери 0 € на початок.
    const isPhantom = (p: ProductDTO) =>
      p.price === 0 || (p.quantityStock === 0 && p.quantityStore === 0);
    return [...list].sort((a, b) => {
      const pa = isPhantom(a), pb = isPhantom(b);
      if (pa !== pb) return pa ? 1 : -1;
      return sortOrder === 'asc' ? a.price - b.price : b.price - a.price;
    });
  })();

  return (
    <div className={`min-w-0 pb-24 ${columnClassName} md:pb-0`}>
      <div className="mb-4">
      </div>

      {sub && (
        <>
          <h2 className="text-xl font-semibold mb-4">
            {activeSub?.name ?? sub}
          </h2>
          {activeSub?.description && (
            <p className="-mt-3 mb-4 text-sm text-gray-600">
              {activeSub.description}
            </p>
          )}
        </>
      )}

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
          <div className="flex items-center justify-between flex-wrap gap-2">
            {/* Compteur */}
            <div className="flex items-center gap-3 text-sm text-gray-600">
              <span>Nombre d&apos;articles trouvés :</span>
              <span className="font-semibold">{data.totalCount}</span>
              {selectedVehicle && (
                <span className="text-orange-600 font-medium">
                  — compatibles avec votre véhicule
                </span>
              )}
            </div>

            {/* Desktop: tri + filtre marque */}
            <div className="relative z-40 hidden md:flex items-center gap-2">
              {/* Boutons de tri */}
              <div className="flex items-center gap-1 border border-gray-200 rounded-xl p-1">
                {(['none', 'asc', 'desc'] as const).map(opt => (
                  <button
                    key={opt}
                    onClick={() => setSortOrder(opt)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      sortOrder === opt
                        ? 'text-white'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                    style={sortOrder === opt ? { backgroundColor: ORANGE } : {}}
                  >
                    {opt === 'none' ? 'Par défaut' : opt === 'asc' ? 'Prix ↑' : 'Prix ↓'}
                  </button>
                ))}
              </div>

              {/* Dropdown filtre par marque */}
              {allBrands.length > 0 && (
                <div className="relative">
                  <button
                    onClick={() => setDesktopBrandsOpen(v => !v)}
                    className={`flex items-center gap-2 px-3 py-2 border rounded-xl text-xs font-medium transition-colors ${
                      brandFilters.length > 0
                        ? 'bg-orange-50 text-[#FF6B00]'
                        : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                    style={brandFilters.length > 0 ? { borderColor: ORANGE } : {}}
                  >
                    Marque
                    {brandFilters.length > 0 && (
                      <span className="text-white rounded-full text-xs font-bold w-4 h-4 flex items-center justify-center"
                        style={{ backgroundColor: ORANGE }}>
                        {brandFilters.length}
                      </span>
                    )}
                    <svg className={`w-3 h-3 transition-transform duration-150 ${desktopBrandsOpen ? 'rotate-180' : ''}`}
                      fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {desktopBrandsOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setDesktopBrandsOpen(false)} />
                      <div className="absolute right-0 top-full z-50 mt-1.5 min-w-45 max-h-60 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl">
                        {allBrands.map(brand => {
                          const checked = brandFilters.includes(brand);
                          return (
                            <label key={brand}
                              className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-gray-50 transition-colors">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setBrandFilters(prev =>
                                    checked ? prev.filter(b => b !== brand) : [...prev, brand]
                                  )
                                }
                                className="w-4 h-4 rounded accent-[#FF6B00] cursor-pointer"
                              />
                              <span className="text-sm text-gray-800">{brand}</span>
                            </label>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Réinitialiser */}
              {(sortOrder !== 'none' || brandFilters.length > 0) && (
                <button
                  onClick={() => { setSortOrder('none'); setBrandFilters([]); }}
                  className="text-xs text-red-500 hover:text-red-700 transition-colors"
                >
                  Réinitialiser
                </button>
              )}
            </div>
          </div>

          {/* Filtre « variante de freinage » (essieu + Ø disque/taille) — présent seulement si le serveur
              renvoie des variantes (flag actif + catégorie freinage + ≥2 variantes). Filtrage SERVEUR. */}
          {data.variants && data.variants.length > 1 && (
            <div className="mt-4">
              <p className="text-xs text-gray-500 mb-2">Filtrer par disque / taille de frein :</p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setSelectedVariant(null)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    selectedVariant === null ? 'text-white' : 'border-gray-300 text-gray-700 hover:border-gray-500'
                  }`}
                  style={selectedVariant === null ? { backgroundColor: ORANGE, borderColor: ORANGE } : {}}
                >
                  Tout
                </button>
                {data.variants.map(v => (
                  <button
                    key={v.key}
                    onClick={() => setSelectedVariant(v.key === selectedVariant ? null : v.key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      selectedVariant === v.key ? 'text-white' : 'border-gray-300 text-gray-700 hover:border-gray-500'
                    }`}
                    style={selectedVariant === v.key ? { backgroundColor: ORANGE, borderColor: ORANGE } : {}}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {sortedProducts.length === 0 ? (
            <div className="mt-10 py-10 text-center text-gray-500">
              {selectedVehicle
                ? "Aucun article compatible avec ce véhicule en stock."
                : "Aucun article dans cette catégorie."}
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-3 md:gap-0 md:divide-y md:divide-gray-200 md:border-y md:border-gray-200">
              {sortedProducts.map((p, index) => {
                const cartProduct = {
                  id:          String(p.id),
                  title:       p.title,
                  price:       p.price,
                  image:       p.images[0]?.url,
                  description: p.description ?? undefined,
                  quantity:    p.quantityStore,
                };
                const priceLabel = p.price.toLocaleString('fr-FR', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                });
                return (
                <article
                  key={p.id}
                  className="relative rounded-2xl border border-gray-200 bg-white p-3 shadow-sm md:rounded-none md:border-0 md:bg-transparent md:p-0 md:py-5 md:shadow-none md:hover:bg-gray-50/80"
                >
                  <div className="flex items-center gap-3 md:hidden">
                    <div className="relative h-28 w-[5.25rem] shrink-0 overflow-hidden">
                      {p.images.length > 0 ? (
                        <Image
                          src={p.images[0].url}
                          alt=""
                          fill
                          sizes="84px"
                          className="object-contain"
                          priority={index === 0}
                        />
                      ) : (
                        <span className="absolute inset-0 flex items-center justify-center text-center text-[10px] text-gray-400">
                          Photo indisponible
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/product/${p.slug}`}
                        className="after:absolute after:inset-0 hover:underline"
                      >
                        <h3 className="text-base font-bold leading-snug text-gray-900">
                          {p.title}
                        </h3>
                      </Link>
                      {p.compatibilityUncertain && (
                        <span
                          title="Vérifiez la référence avant de commander — contactez-nous en cas de doute."
                          className="relative z-20 mt-1 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200"
                        >
                          À confirmer avant achat
                        </span>
                      )}
                      {p.description && (
                        <p className="mt-1 line-clamp-3 text-sm leading-5 text-gray-600 wrap-break-word">
                          {p.description}
                        </p>
                      )}
                      <ProductSideIcon side={p.side} labeled className="h-11" />

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="text-xl font-bold leading-none tracking-tight text-gray-900">
                          {priceLabel} €
                        </div>
                        <div className="relative z-20">
                          <AddToCartButton
                            iconOnly
                            variant="orange"
                            label="Ajouter au panier"
                            icon={<ShoppingCart className="size-5" />}
                            product={cartProduct}
                          />
                        </div>
                      </div>

                      {(p.quantityStock > 0 || p.quantityStore > 0) && (
                        <InStock
                          layout="row"
                          className="mt-1.5"
                          quantityStock={p.quantityStock}
                          quantityStore={p.quantityStore}
                        />
                      )}
                      {p.quantityStore === 0 && p.quantityStock === 0 && (
                        <div className="mt-1.5 flex flex-col items-start gap-1">
                          <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-1 text-sm text-red-800">
                            Fabriqué sur commande.
                          </span>
                          <span className="px-0.5 text-sm text-red-800">
                            Livraison sous 5 à 10 jours.
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="hidden items-start gap-6 md:flex">
                    <div className="flex w-36 shrink-0 flex-col gap-2">
                      <ManufacturerLogo
                        title={p.title}
                        description={p.description}
                        findManufacturer={findManufacturer}
                        className="h-14"
                      />
                      <Link
                        href={`/product/${p.slug}`}
                        className="relative size-28 overflow-hidden bg-white"
                      >
                        {p.images.length > 0 ? (
                          <Image
                            src={p.images[0].url}
                            alt={p.title}
                            fill
                            sizes="112px"
                            className="object-contain"
                            priority={index === 0}
                          />
                        ) : (
                          <span className="absolute inset-0 flex items-center justify-center text-xs text-gray-400">
                            Photo indisponible
                          </span>
                        )}
                      </Link>
                    </div>

                    <div className="min-w-0 flex-1">
                      {p.code && (
                        <div className="text-sm text-gray-500">
                          Code: <span className="font-medium text-gray-800">{p.code}</span>
                        </div>
                      )}
                      <Link href={`/product/${p.slug}`} className="hover:underline">
                        <h3 className="mt-0.5 text-base font-bold leading-snug text-gray-900">
                          {p.title}
                        </h3>
                      </Link>
                      {p.compatibilityUncertain && (
                        <span
                          title="Vérifiez la référence avant de commander — contactez-nous en cas de doute."
                          className="mt-1 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200"
                        >
                          À confirmer avant achat
                        </span>
                      )}
                      {p.description && (
                        <p className="mt-1.5 line-clamp-3 text-sm leading-5 text-gray-600 wrap-break-word">
                          {p.description}
                        </p>
                      )}
                      <ProductSideIcon side={p.side} labeled className="h-11" />
                    </div>

                    <div className="flex w-54 shrink-0 flex-col items-start gap-1.5">
                      <div className="text-2xl font-bold leading-none text-gray-900">
                        {p.price.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €
                      </div>

                      {(p.quantityStock > 0 || p.quantityStore > 0) && (
                        <InStock
                          className="items-start"
                          quantityStock={p.quantityStock}
                          quantityStore={p.quantityStore}
                        />
                      )}
                      {p.quantityStore === 0 && p.quantityStock === 0 && (
                        <div className="flex flex-col items-start gap-1">
                          <span className="inline-flex items-center rounded-full bg-red-100 px-3 py-1 text-xs text-red-800">
                            Fabriqué sur commande.
                          </span>
                          <span className="inline-flex items-center px-1 text-xs text-red-800">
                            Livraison sous 5 à 10 jours.
                          </span>
                        </div>
                      )}

                      <AddToCartWithQty
                        hideQty
                        variant="orange"
                        className="whitespace-nowrap text-sm"
                        icon={<ShoppingCart className="size-4" />}
                        product={cartProduct}
                      />
                    </div>
                  </div>
                </article>
                );
              })}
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

      {/* Мобільна версія: фіксована кнопка внизу екрана */}
      {data && (
        <div className="md:hidden fixed left-0 right-0 flex justify-center z-30 pointer-events-none" style={{ bottom: '1.5rem' }}>
          <button
            onClick={() => { setBrandsOpen(brandFilters.length > 0); setMobileSortOpen(true); }}
            className="pointer-events-auto flex items-center gap-2 px-5 py-3 rounded-full text-white font-semibold text-sm shadow-xl active:scale-95 transition-transform"
            style={{ backgroundColor: ORANGE }}
          >
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h18M7 10h10M11 16h2" />
            </svg>
            Filtrer
            {brandFilters.length > 0 && (
              <span className="bg-white text-[#FF6B00] rounded-full text-xs font-bold w-5 h-5 flex items-center justify-center ml-0.5">
                {brandFilters.length}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Мобільна версія: bottom sheet фільтра */}
      {mobileSortOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileSortOpen(false)} />
          <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl max-h-[80vh] flex flex-col">

            <div className="px-5 py-4 border-b flex items-center justify-between shrink-0">
              <span className="font-semibold">Filtrer</span>
              <button onClick={() => setMobileSortOpen(false)} className="text-gray-400 hover:text-black text-2xl leading-none">×</button>
            </div>

            <div className="overflow-y-auto flex-1 px-5 py-4 space-y-5">

              {/* Навігація по підкатегоріях */}
              {subcategories && subcategories.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">Sous-catégories</p>
                  <div className="flex flex-col gap-1">
                    {subcategories.map(cat => (
                      <Link
                        key={cat.slug}
                        href={`/category/${slug}?sub=${cat.slug}`}
                        onClick={() => setMobileSortOpen(false)}
                        className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                          cat.slug === sub
                            ? 'bg-orange-50 font-semibold'
                            : 'text-gray-700 hover:bg-gray-50'
                        }`}
                        style={cat.slug === sub ? { color: ORANGE } : {}}
                      >
                        {cat.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Фільтр за брендом */}
              {allBrands.length > 0 && (
                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <button
                    onClick={() => setBrandsOpen(v => !v)}
                    className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold bg-gray-50 hover:bg-gray-100 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      Marque
                      {brandFilters.length > 0 && (
                        <span className="text-xs font-bold rounded-full px-2 py-0.5 text-white" style={{ backgroundColor: ORANGE }}>
                          {brandFilters.length}
                        </span>
                      )}
                    </span>
                    <svg
                      className={`w-4 h-4 text-gray-500 transition-transform duration-200 ${brandsOpen ? 'rotate-180' : ''}`}
                      fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {brandsOpen && (
                    <div className="divide-y divide-gray-100 max-h-52 overflow-y-auto">
                      {allBrands.map(brand => {
                        const checked = brandFilters.includes(brand);
                        return (
                          <label
                            key={brand}
                            className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-gray-50 transition-colors"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setBrandFilters(prev =>
                                  checked ? prev.filter(b => b !== brand) : [...prev, brand]
                                )
                              }
                              className="w-4 h-4 rounded accent-[#FF6B00] cursor-pointer"
                            />
                            <span className="text-sm text-gray-800">{brand}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

            </div>

            {/* Кнопки підтвердження та скидання */}
            <div className="px-5 pb-6 pt-3 border-t shrink-0 flex flex-col gap-2">
              <button
                onClick={() => setMobileSortOpen(false)}
                className="w-full py-3.5 rounded-xl text-white font-semibold text-sm"
                style={{ backgroundColor: ORANGE }}
              >
                Valider
              </button>
              {brandFilters.length > 0 && (
                <button
                  onClick={() => setBrandFilters([])}
                  className="w-full py-3 text-sm text-red-500 hover:text-red-700 border border-red-200 rounded-xl transition-colors"
                >
                  Réinitialiser les filtres
                </button>
              )}
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
