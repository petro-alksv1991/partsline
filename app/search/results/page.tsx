"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import BreadCrumbs from "@/components/common/BreadCrumbs";
import {
  TECDOC_TO_DB_CATEGORY,
  DB_PARENT_CATEGORIES,
  DB_CATEGORY_NAMES,
} from "@/lib/tecdoc-category-map";
import type { VehicleDetails } from "@/lib/tecdoc";
import type { VISVehicle } from "@/lib/vis";
import type { StockProduct } from "@/app/api/search/results/route";

// Parent IDs that are vehicle-independent — sidebar shows "Universel" instead of OEM count
const UNIVERSAL_DB_PARENT_IDS = new Set([40, 98, 104]);

// ─── Типи ────────────────────────────────────────────────────────────────────

interface AssemblyGroup {
  assemblyGroupNodeId: number;
  assemblyGroupName: string;
  count: number;
}

interface GroupedCategory {
  groupName: string;
  dbParentId: number | null;
  totalCount: number;
  children: AssemblyGroup[];
}

// Спрощена версія TecDocArticle для UI — без oemNumbers (вони вже використані для cross-match на сервері)
interface CatalogArticle {
  dataSupplierId: number;   // sert de clé React (avec articleNumber)
  articleNumber: string;
  mfrName: string;
  genericArticleDescription: string;
  imageUrl?: string;
}

interface BrakeVariant {
  key: string;
  axle: 'AV' | 'AR' | null;
  disc: number | null;
  size: string | null;
  label: string;
  productIds: number[];
}

interface SearchResult {
  ok: true;
  pending?: boolean;
  kTypeNumber: number;
  allVehicles: VISVehicle[];
  vehicle: { carName: string; mfrName: string; details: VehicleDetails | null };
  assemblyGroups: AssemblyGroup[];
  totalFromTecDoc: number;
  catalogResults: CatalogArticle[];
  stockResults: StockProduct[];
  brakeVariants?: Record<string, BrakeVariant[]>; // facette freinage par slug (optionnelle, flag serveur)
}

// ─── Хелпери ─────────────────────────────────────────────────────────────────

function dedupFacets(facets: AssemblyGroup[]): AssemblyGroup[] {
  const map = new Map<string, AssemblyGroup>();
  for (const f of facets) {
    const ex = map.get(f.assemblyGroupName);
    if (!ex || f.count > ex.count) map.set(f.assemblyGroupName, f);
  }
  return Array.from(map.values());
}

/** Групує фасети TecDoc за відповідними батьківськими категоріями БД. */
function buildTecDocGrouped(facets: AssemblyGroup[]): GroupedCategory[] {
  const unique = dedupFacets(facets);
  const groupMap = new Map<string, GroupedCategory>();

  for (const parent of DB_PARENT_CATEGORIES) {
    groupMap.set(parent.name, {
      groupName: parent.name,
      dbParentId: parent.id,
      totalCount: 0,
      children: [],
    });
  }
  groupMap.set("Autres", { groupName: "Autres", dbParentId: null, totalCount: 0, children: [] });

  for (const facet of unique) {
    const dbCatId = TECDOC_TO_DB_CATEGORY[facet.assemblyGroupName];
    let placed = false;
    if (dbCatId != null) {
      const parent = DB_PARENT_CATEGORIES.find(
        p => p.id === dbCatId || p.childIds.includes(dbCatId),
      );
      if (parent) {
        const g = groupMap.get(parent.name)!;
        g.children.push(facet);
        g.totalCount += facet.count;
        placed = true;
      }
    }
    if (!placed) {
      const g = groupMap.get("Autres")!;
      g.children.push(facet);
      g.totalCount += facet.count;
    }
  }

  return Array.from(groupMap.values())
    .filter(g => g.totalCount > 0)
    .sort((a, b) => {
      if (a.groupName === "Autres") return 1;
      if (b.groupName === "Autres") return -1;
      return b.totalCount - a.totalCount;
    });
}

// ─── Сторінка ─────────────────────────────────────────────────────────────────

export default function SearchResultsPage() {
  const searchParams = useSearchParams();
  const router       = useRouter();

  const type       = (searchParams.get("type") ?? "plate") as "plate" | "vin" | "ktype";
  const q          = searchParams.get("q") ?? "";
  const storageKey = searchParams.get("key");

  // ── Основний стан ────────────────────────────────────────────────────────
  const [result,       setResult]       = useState<SearchResult | null>(null);
  const [loading,      setLoading]      = useState(true);
  const [loadingMore,  setLoadingMore]  = useState(false);
  const [error,        setError]        = useState<string | null>(null);
  const [cachedGroups, setCachedGroups] = useState<AssemblyGroup[]>([]);
  const [activeTab,    setActiveTab]    = useState<"stock" | "catalog">("stock");
  const [currentPage,  setCurrentPage]  = useState(1);
  const [detailsOpen,  setDetailsOpen]  = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [sortOrder,    setSortOrder]    = useState<'none' | 'asc' | 'desc'>('none');
  const [brandFilter,  setBrandFilter]  = useState<string | null>(null);
  const [mobileSortFilterOpen, setMobileSortFilterOpen] = useState(false);

  // ── Базовий склад + загальна кількість — встановлюються одноразово при завантаженні, ніколи не перезаписуються ──
  // cachedTotal зберігає "Toutes catégories" кількість TecDoc для заголовка — кліки по категоріях
  // оновлюють result.totalFromTecDoc, але cachedTotal залишається незмінним
  const [baseStockResults, setBaseStockResults] = useState<StockProduct[]>([]);
  const [cachedTotal,      setCachedTotal]      = useState<number>(0);
  // Facette freinage capturée à l'init (comme baseStockResults) pour survivre aux clics catégorie.
  const [baseBrakeVariants, setBaseBrakeVariants] = useState<Record<string, BrakeVariant[]>>({});
  const [selectedVariant,   setSelectedVariant]   = useState<string | null>(null);

  // ── Стан бокової панелі TecDoc (каталог) ─────────────────────────────────
  const [activeTecDocNodeId,    setActiveTecDocNodeId]    = useState<number | null>(null);
  const [expandedTecDocGroups,  setExpandedTecDocGroups]  = useState<Set<string>>(new Set());
  const [showAllTecDocGroups,   setShowAllTecDocGroups]   = useState(false);

  // ── Стан бокової панелі БД (склад) ───────────────────────────────────────
  const [activeDbParentId, setActiveDbParentId] = useState<number | null>(null);
  const [activeDbChildId,  setActiveDbChildId]  = useState<number | null>(null);
  const [expandedDbGroups, setExpandedDbGroups] = useState<Set<number>>(new Set());

  // kType résolu après le premier appel — évite de re-appeler VIS à chaque changement de catégorie.
  // REF (et non state) VOLONTAIREMENT : aucun rendu n'en dépend, et en state il changeait l'identité de
  // `doFetch` → l'effet d'init (qui a `doFetch` en dépendance) se relançait après CHAQUE première réponse
  // = 2 exécutions backend complètes par recherche + clignotement (setLoading(true) du 2e passage).
  // Remis à null à chaque nouvelle recherche (voir l'effet) pour ne jamais réutiliser le kType du véhicule précédent.
  const resolvedKTypeRef = useRef<number | null>(null);
  const searchGen = useRef(0);

  // ── Fetch-хелпер ─────────────────────────────────────────────────────────
  const doFetch = useCallback(
    async (opts: { assemblyGroupNodeId?: number; page?: number } = {}) => {
      // Si kType déjà résolu (plate/vin), utilise ktype directement — 0 crédit VIS
      const resolvedKType = resolvedKTypeRef.current;
      const fetchType = resolvedKType != null && (type === 'plate' || type === 'vin') ? 'ktype' : type;
      const fetchQ    = resolvedKType != null && (type === 'plate' || type === 'vin') ? String(resolvedKType) : q;
      const res = await fetch("/api/search/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: fetchType,
          q:    fetchQ,
          page: opts.page ?? 1,
          perPage: 50,
          ...(opts.assemblyGroupNodeId != null && { assemblyGroupNodeId: opts.assemblyGroupNodeId }),
        }),
      });
      return res.json() as Promise<SearchResult | { ok: false; error: string }>;
    },
    [type, q],
  );

  const fetchReady = useCallback(
    async (opts: { assemblyGroupNodeId?: number; page?: number } = {}, gen: number = searchGen.current) => {
      for (;;) {
        if (gen !== searchGen.current) return { ok: false as const, error: "cancelled" };
        const data = await doFetch(opts);
        if (gen !== searchGen.current) return { ok: false as const, error: "cancelled" };
        if (!data.ok || !(data as SearchResult).pending) return data;
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    },
    [doFetch],
  );

  // ── Початкове завантаження ────────────────────────────────────────────────
  useEffect(() => {
    if (!q) { router.push("/"); return; }

    setActiveTecDocNodeId(null);
    setExpandedTecDocGroups(new Set());
    setShowAllTecDocGroups(false);
    setActiveDbParentId(null);
    setActiveDbChildId(null);
    setExpandedDbGroups(new Set());
    setCurrentPage(1);
    setActiveTab("stock");
    setSortOrder('none');
    setBrandFilter(null);
    setBaseStockResults([]);
    setBaseBrakeVariants({});
    setSelectedVariant(null);
    setLoading(true);
    setError(null);
    resolvedKTypeRef.current = null;   // nouvelle recherche → ne jamais réutiliser le kType du véhicule précédent

    const gen = ++searchGen.current;
    let cancelled = false;
    async function init() {
      // Швидкий шлях: home-inner.tsx зберігає повний SearchResult у sessionStorage перед redirect,
      // що дозволяє уникнути повторного API-запиту при першому рендері сторінки
      if (storageKey) {
        const stored = sessionStorage.getItem(storageKey);
        if (stored) {
          try {
            const data = JSON.parse(stored) as SearchResult;
            sessionStorage.removeItem(storageKey);
            if (!data.pending) {
              setResult(data);
              setCachedGroups(data.assemblyGroups ?? []);
              setBaseStockResults(data.stockResults ?? []);
              setBaseBrakeVariants(data.brakeVariants ?? {});
              setCachedTotal(data.totalFromTecDoc);
              resolvedKTypeRef.current = data.kTypeNumber;
              setLoading(false);
              return;
            }
          } catch {}
        }
      }
      try {
        const data = await fetchReady({}, gen);
        if (cancelled) return;
        if (!data.ok) {
          setError((data as { ok: false; error: string }).error ?? "Erreur lors de la recherche");
        } else {
          const sr = data as SearchResult;
          setResult(sr);
          setCachedGroups(sr.assemblyGroups ?? []);
          setBaseStockResults(sr.stockResults ?? []);
          setBaseBrakeVariants(sr.brakeVariants ?? {});
          setCachedTotal(sr.totalFromTecDoc);
          resolvedKTypeRef.current = sr.kTypeNumber;
        }
      } catch {
        if (!cancelled) setError("Erreur de connexion au serveur");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void init();
    return () => { cancelled = true; };
  }, [q, type, storageKey, fetchReady, router]);

  // ── Клік по категорії БД (вкладка склад) — чисто клієнтський фільтр, без API-запиту ──
  const handleDbCategoryClick = useCallback(
    (parentId: number | null, childId?: number | null) => {
      setActiveDbParentId(parentId);
      setActiveDbChildId(childId ?? null);
      setMobileFilterOpen(false);
      if (parentId !== null) {
        setExpandedDbGroups(prev => new Set([...prev, parentId]));
      }
    },
    [],
  );

  // ── Клік по категорії TecDoc (вкладка каталог) — API-запит, автоперемикання вкладки ──
  // applyCache: зберігає кешовані assemblyGroups і baseStockResults при зміні категорії/сторінки
  const applyCache = useCallback(
    (sr: SearchResult): SearchResult => ({
      ...sr,
      assemblyGroups: cachedGroups,
      stockResults:   baseStockResults,
    }),
    [cachedGroups, baseStockResults],
  );

  const handleTecDocCategoryClick = useCallback(
    async (nodeId: number | null) => {
      setActiveTecDocNodeId(nodeId);
      setCurrentPage(1);
      setMobileFilterOpen(false);
      setActiveTab("catalog");

      setLoadingMore(true);
      try {
        const data = await fetchReady({ assemblyGroupNodeId: nodeId ?? undefined });
        if (data.ok) {
          const sr = data as SearchResult;
          setResult(prev => prev ? applyCache(sr) : { ...sr, stockResults: baseStockResults });
        }
      } finally {
        setLoadingMore(false);
      }
    },
    [fetchReady, applyCache, baseStockResults],
  );

  // ── Клік по бейджу складу в боковій панелі каталогу — перемикання на вкладку склад ──
  const handleStockBadgeClick = useCallback(
    (dbCategoryId: number, e: React.MouseEvent) => {
      e.stopPropagation();
      const parent = DB_PARENT_CATEGORIES.find(
        p => p.id === dbCategoryId || p.childIds.includes(dbCategoryId),
      );
      if (parent) {
        setActiveDbParentId(parent.id);
        setActiveDbChildId(dbCategoryId !== parent.id ? dbCategoryId : null);
        setExpandedDbGroups(prev => new Set([...prev, parent.id]));
      } else {
        setActiveDbParentId(dbCategoryId);
        setActiveDbChildId(null);
      }
      setActiveTab("stock");
      setMobileFilterOpen(false);
    },
    [],
  );

  const handleToggleTecDocGroup = useCallback((groupName: string) => {
    setExpandedTecDocGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupName)) next.delete(groupName); else next.add(groupName);
      return next;
    });
  }, []);

  const handleToggleDbGroup = useCallback((parentId: number) => {
    setExpandedDbGroups(prev => {
      const next = new Set(prev);
      if (next.has(parentId)) next.delete(parentId); else next.add(parentId);
      return next;
    });
  }, []);

  const handlePageChange = useCallback(
    async (page: number) => {
      setCurrentPage(page);
      setLoadingMore(true);
      try {
        const data = await fetchReady({
          assemblyGroupNodeId: activeTecDocNodeId ?? undefined,
          page,
        });
        if (data.ok) {
          const sr = data as SearchResult;
          setResult(prev => prev ? applyCache(sr) : { ...sr, stockResults: baseStockResults });
          document.getElementById("catalog-section")?.scrollIntoView({ behavior: "smooth" });
        }
      } finally {
        setLoadingMore(false);
      }
    },
    [fetchReady, activeTecDocNodeId, applyCache, baseStockResults],
  );

  // ── Обчислювані значення ──────────────────────────────────────────────────

  /** Плаский список ID категорій, що відповідають поточному фільтру БД. */
  const activeDbCategoryIds = useMemo<number[]>(() => {
    if (activeDbParentId === null) return [];
    if (activeDbChildId !== null) return [activeDbChildId];
    const parent = DB_PARENT_CATEGORIES.find(p => p.id === activeDbParentId);
    if (!parent) return [activeDbParentId];
    return [parent.id, ...parent.childIds];
  }, [activeDbParentId, activeDbChildId]);

  // base filtré par catégorie (AVANT le filtre variante) — sert aussi à détecter les variantes pertinentes
  const categoryBase = useMemo(() =>
    activeDbCategoryIds.length === 0
      ? baseStockResults
      : baseStockResults.filter(p => activeDbCategoryIds.includes(p.categoryId)),
    [baseStockResults, activeDbCategoryIds]);

  // Variantes de freinage présentes dans la catégorie active (intersection par productIds → pas besoin
  // de mapper categoryId→slug). productIds restreints aux produits réellement affichés.
  const activeVariants = useMemo(() => {
    const all = Object.values(baseBrakeVariants).flat();
    if (all.length === 0) return [];
    const ids = new Set(categoryBase.map(p => p.id));
    return all
      .map(v => ({ ...v, productIds: v.productIds.filter(id => ids.has(id)) }))
      .filter(v => v.productIds.length > 0);
  }, [baseBrakeVariants, categoryBase]);

  // Reset du filtre variante quand la catégorie active change (évite un filtre orphelin d'une autre catégorie).
  useEffect(() => { setSelectedVariant(null); }, [activeDbCategoryIds]);

  const displayedStock = useMemo(() => {
    let base = categoryBase;
    if (selectedVariant && activeVariants.length > 1) {
      const sel = activeVariants.find(v => v.key === selectedVariant);
      if (sel) {
        const inSel = new Set(sel.productIds);
        const categorized = new Set(activeVariants.flatMap(v => v.productIds));
        base = base.filter(p => inSel.has(p.id) || !categorized.has(p.id)); // variante + non-catégorisés (FN-safe)
      }
    }
    if (sortOrder === 'asc')  return [...base].sort((a, b) => a.price - b.price);
    if (sortOrder === 'desc') return [...base].sort((a, b) => b.price - a.price);
    return base;
  }, [categoryBase, selectedVariant, activeVariants, sortOrder]);

  const catalogBrands = useMemo(() => {
    if (!result) return [];
    return [...new Set(result.catalogResults.map(a => a.mfrName).filter(Boolean))].sort();
  }, [result]);

  const displayedCatalog = useMemo(() => {
    if (!result) return [];
    if (!brandFilter) return result.catalogResults;
    return result.catalogResults.filter(a => a.mfrName === brandFilter);
  }, [result, brandFilter]);

  /** Кількість товарів на складі за категорією БД (ключ — categoryId).
   *  UNE seule passe sur le stock (histogramme par categoryId) au lieu d'un `.filter()` complet par
   *  parent ET par enfant (~130 passes sur plusieurs centaines de produits). Résultat identique. */
  const dbStockCounts = useMemo(() => {
    const byCat = new Map<number, number>();
    for (const p of baseStockResults) byCat.set(p.categoryId, (byCat.get(p.categoryId) ?? 0) + 1);
    const counts: Record<number, number> = {};
    for (const parent of DB_PARENT_CATEGORIES) {
      let total = byCat.get(parent.id) ?? 0;
      for (const childId of parent.childIds) {
        const c = byCat.get(childId) ?? 0;
        counts[childId] = c;
        total += c;
      }
      counts[parent.id] = total;
    }
    return counts;
  }, [baseStockResults]);

  const activeDbCategoryName = useMemo(() => {
    if (activeDbChildId !== null) return DB_CATEGORY_NAMES[activeDbChildId] ?? null;
    if (activeDbParentId !== null) return DB_CATEGORY_NAMES[activeDbParentId] ?? null;
    return null;
  }, [activeDbParentId, activeDbChildId]);

  // cachedGroups наповнюються при першому завантаженні і не обнуляються при переключенні категорій
  const facets = cachedGroups.length > 0 ? cachedGroups : (result?.assemblyGroups ?? []);
  const groupedCategories = useMemo(() => buildTecDocGrouped(facets), [facets]);

  const activeTecDocCategoryName = useMemo(() => {
    if (activeTecDocNodeId === null) return null;
    const group = cachedGroups.find(g => g.assemblyGroupNodeId === activeTecDocNodeId);
    return group?.assemblyGroupName ?? null;
  }, [activeTecDocNodeId, cachedGroups]);

  const hasStockSidebar   = DB_PARENT_CATEGORIES.some(p => (dbStockCounts[p.id] ?? 0) > 0);
  const hasCatalogSidebar = groupedCategories.length > 0;
  const hasSidebar        = activeTab === "stock" ? hasStockSidebar : hasCatalogSidebar;

  // ── Завантаження / Помилка ────────────────────────────────────────────────
  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-lg text-gray-500">Chargement des résultats...</div>
        </div>
      </main>
    );
  }

  if (error || !result) {
    const notFound = (error ?? "").toLowerCase().includes("non trouvé");
    return (
      <main className="max-w-7xl mx-auto px-4 py-8">
        <BreadCrumbs><>/ <span>Recherche</span></></BreadCrumbs>
        <div className="mt-6 p-4 rounded-xl bg-red-50 text-red-700 border border-red-200">
          {error ?? "Résultats non disponibles"}
        </div>
        {notFound && type === "vin" && (
          <p className="mt-3 text-sm text-gray-600">
            Essayez une recherche par{" "}
            <Link href="/" className="text-blue-600 underline">immatriculation</Link>.
          </p>
        )}
        <Link href="/" className="mt-5 inline-block px-4 py-2 bg-black text-white rounded-xl hover:bg-gray-800">
          Retour à l'accueil
        </Link>
      </main>
    );
  }

  // ── Рендер ────────────────────────────────────────────────────────────────
  const perPage    = 50;
  const totalPages = Math.ceil(result.totalFromTecDoc / perPage);

  const displayName = result.vehicle.details?.vehicleModelSeriesName
    ? `${result.vehicle.details.mfrName || result.vehicle.mfrName} ${result.vehicle.details.vehicleModelSeriesName}`
    : result.vehicle.carName || result.vehicle.mfrName;

  const mobileFilterLabel = activeTab === "stock" && activeDbCategoryName
    ? `Filtré : ${activeDbCategoryName}`
    : activeTab === "catalog" && activeTecDocNodeId
      ? "Filtré : catégorie"
      : "Filtrer par catégorie";

  const sharedSidebarProps = {
    groupedCategories,
    baseStockResults,
    dbStockCounts,
    totalFromTecDoc: cachedTotal,
    activeTecDocNodeId,
    activeDbParentId,
    activeDbChildId,
    expandedTecDocGroups,
    expandedDbGroups,
    showAllTecDocGroups,
    activeTab,
    onToggleTecDocGroup:   handleToggleTecDocGroup,
    onSelectTecDoc:        handleTecDocCategoryClick,
    onClearTecDoc:         () => handleTecDocCategoryClick(null),
    onToggleDbGroup:       handleToggleDbGroup,
    onSelectDbParent:      (id: number | null) => handleDbCategoryClick(id),
    onSelectDbChild:       (parentId: number, childId: number) => handleDbCategoryClick(parentId, childId),
    onClearDb:             () => handleDbCategoryClick(null),
    onStockBadgeClick:     handleStockBadgeClick,
    onToggleShowAll:       () => setShowAllTecDocGroups(v => !v),
  };

  return (
    <main className="max-w-7xl mx-auto px-4 py-8 pb-24 md:pb-8">
      {/* Mobile: retour catégories */}
      <Link href="/" className="md:hidden flex items-center gap-1 text-sm text-gray-500 hover:text-black mb-3">
        <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Toutes les pièces auto
      </Link>

      <BreadCrumbs><>/ <span>Résultats de recherche</span></></BreadCrumbs>

      {/* Header */}
      <div className="mt-4 flex flex-wrap items-baseline gap-3">
        <span className="inline-flex items-center text-sm px-3 py-1 rounded-full bg-gray-100 text-gray-600 font-medium">
          {type === "plate" && "Plaque"}{type === "vin" && "VIN"}{type === "ktype" && "kType"}&nbsp;{q.toUpperCase()}
        </span>
        <h1 className="text-2xl font-semibold">{displayName}</h1>
      </div>
      {result.vehicle.details?.description && (
        <p className="mt-1 text-gray-500 text-sm">{result.vehicle.details.description}</p>
      )}

      {/* Multiple vehicles */}
      {result.allVehicles.length > 1 && (
        <div className="mt-4 p-4 rounded-xl border border-amber-200 bg-amber-50">
          <p className="text-sm font-semibold text-amber-900 mb-2">
            Plusieurs véhicules trouvés — sélectionnez le vôtre
          </p>
          <div className="flex flex-wrap gap-2">
            {result.allVehicles.map(v => (
              <button
                key={v.kTypeNumber}
                onClick={() => router.push(`/search/results?type=ktype&q=${v.kTypeNumber}`)}
                className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${
                  v.kTypeNumber === result.kTypeNumber
                    ? "bg-black text-white border-black"
                    : "bg-white border-gray-300 hover:border-gray-600"
                }`}
              >
                {v.carName || `${v.mfrName} (kType ${v.kTypeNumber})`}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Vehicle info card */}
      <VehicleInfoBlock
        vehicle={result.vehicle}
        kTypeNumber={result.kTypeNumber}
        expanded={detailsOpen}
        onToggle={() => setDetailsOpen(v => !v)}
      />

      {/* Mobile filter button */}
      {hasSidebar && (
        <div className="md:hidden mt-4">
          <button
            onClick={() => setMobileFilterOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 bg-white text-sm font-medium hover:border-gray-500 transition-colors"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm2 4a1 1 0 011-1h8a1 1 0 110 2H6a1 1 0 01-1-1zm2 4a1 1 0 011-1h4a1 1 0 110 2H8a1 1 0 01-1-1z" clipRule="evenodd" />
            </svg>
            <span>{mobileFilterLabel}</span>
            {(activeDbParentId !== null || activeTecDocNodeId !== null) && (
              <span
                className="text-gray-400 hover:text-gray-700 ml-1"
                onClick={e => {
                  e.stopPropagation();
                  if (activeTab === "stock") handleDbCategoryClick(null);
                  else handleTecDocCategoryClick(null);
                }}
              >
                ×
              </span>
            )}
          </button>
        </div>
      )}

      {/* Mobile bottom sheet */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileFilterOpen(false)} />
          <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl max-h-[78vh] flex flex-col">
            <div className="sticky top-0 bg-white px-4 py-3 border-b border-gray-200 flex items-center justify-between rounded-t-2xl">
              <span className="font-semibold text-sm">
                {activeTab === "stock" ? "Filtrer par catégorie" : "Filtrer par pièce"}
              </span>
              <button onClick={() => setMobileFilterOpen(false)} className="text-gray-400 hover:text-gray-700 text-xl leading-none px-1">×</button>
            </div>
            <div className="overflow-y-auto flex-1 p-2">
              <DualSidebar {...sharedSidebarProps} />
            </div>
          </div>
        </div>
      )}

      {/* Two-column layout */}
      <div className="mt-6 flex gap-6 items-start">

        {/* Sidebar — desktop */}
        {hasSidebar && (
          <aside className="hidden md:block w-[260px] shrink-0 sticky top-4">
            <DualSidebar {...sharedSidebarProps} />
          </aside>
        )}

        {/* Main content */}
        <div className="flex-1 min-w-0">

          {/* Tab bar */}
          <div className="flex gap-3 mb-5 flex-wrap items-center">
            <button
              onClick={() => setActiveTab("stock")}
              className={`px-5 py-2.5 rounded-xl font-semibold text-sm transition-colors ${
                activeTab === "stock"
                  ? "bg-[#FFE208] text-black"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {activeDbCategoryName
                ? `${displayedStock.length} en stock • ${activeDbCategoryName}`
                : `En stock [${baseStockResults.length}]`}
            </button>
            <button
              onClick={() => setActiveTab("catalog")}
              className={`px-5 py-2.5 rounded-xl font-semibold text-sm transition-colors ${
                activeTab === "catalog"
                  ? "bg-blue-600 text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {activeTecDocCategoryName
                ? `À commander [${result.totalFromTecDoc}] • ${activeTecDocCategoryName}`
                : `À commander [${result.totalFromTecDoc}]`}
            </button>

            {/* Clear filter */}
            {activeTab === "stock" && activeDbParentId !== null && (
              <button
                onClick={() => handleDbCategoryClick(null)}
                className="ml-auto text-xs text-gray-500 hover:text-gray-800 underline"
              >
                Effacer le filtre
              </button>
            )}
            {activeTab === "catalog" && activeTecDocNodeId !== null && (
              <button
                onClick={() => handleTecDocCategoryClick(null)}
                className="ml-auto text-xs text-gray-500 hover:text-gray-800 underline"
              >
                Effacer le filtre
              </button>
            )}
          </div>

          {loadingMore && <p className="text-sm text-gray-400 mb-4">Chargement...</p>}

          {/* ── En stock tab ── */}
          {activeTab === "stock" && (
            <section>
              {/* Filtre « variante de freinage » (essieu + Ø disque/taille) — présent seulement si la
                  catégorie active expose ≥2 variantes. Filtrage CLIENT via productIds (0 re-fetch). */}
              {activeVariants.length > 1 && (
                <div className="mb-4">
                  <p className="text-xs text-gray-500 mb-2">Filtrer par disque / taille de frein :</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setSelectedVariant(null)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                        selectedVariant === null ? 'bg-black text-white border-black' : 'border-gray-300 text-gray-700 hover:border-gray-500'
                      }`}
                    >
                      Tout
                    </button>
                    {activeVariants.map(v => (
                      <button
                        key={v.key}
                        onClick={() => setSelectedVariant(v.key === selectedVariant ? null : v.key)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                          selectedVariant === v.key ? 'bg-black text-white border-black' : 'border-gray-300 text-gray-700 hover:border-gray-500'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {displayedStock.length > 0 ? (
                // `key` = signature du filtrage courant : un changement de catégorie / variante / tri
                // remonte le composant, ce qui remet le compteur d'affichage à zéro sans useEffect.
                <StockGrid
                  key={`${activeDbParentId}-${activeDbChildId}-${selectedVariant}-${sortOrder}`}
                  products={displayedStock}
                />
              ) : (
                <div className="p-6 rounded-xl bg-gray-50 border text-gray-600">
                  {activeDbCategoryName
                    ? `Aucune pièce en stock dans la catégorie "${activeDbCategoryName}".`
                    : "Aucune pièce en stock."}
                </div>
              )}
            </section>
          )}

          {/* ── À commander tab ── */}
          {activeTab === "catalog" && (
            <section id="catalog-section">
              {displayedCatalog.length > 0 ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {displayedCatalog.map(a => (
                      <CatalogArticleCard key={`${a.dataSupplierId}-${a.articleNumber}`} article={a} />
                    ))}
                  </div>
                  {result.totalFromTecDoc > perPage && (
                    <div className="mt-8 flex items-center justify-center gap-4">
                      <button
                        onClick={() => handlePageChange(currentPage - 1)}
                        disabled={currentPage <= 1 || loadingMore}
                        className="px-4 py-2 rounded-xl border bg-white disabled:opacity-40 hover:bg-gray-50"
                      >
                        ← Précédent
                      </button>
                      <span className="text-sm text-gray-600">
                        Page {currentPage} / {totalPages}
                      </span>
                      <button
                        onClick={() => handlePageChange(currentPage + 1)}
                        disabled={currentPage >= totalPages || loadingMore}
                        className="px-4 py-2 rounded-xl border bg-white disabled:opacity-40 hover:bg-gray-50"
                      >
                        Suivant →
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-6 rounded-xl bg-gray-50 border text-gray-600">
                  Aucun article TecDoc pour ce filtre.
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      <div className="mt-10">
        <Link href="/" className="inline-block px-4 py-2 bg-black text-white rounded-xl hover:bg-gray-800">
          Nouvelle recherche
        </Link>
      </div>

      {/* ── Mobile: bouton flottant Trier / Filtrer ─────────────────────────── */}
      <div className="md:hidden fixed bottom-5 left-0 right-0 flex justify-center z-30 pointer-events-none">
        <button
          onClick={() => setMobileSortFilterOpen(true)}
          className="pointer-events-auto flex items-center gap-2 px-5 py-3 rounded-full text-white font-semibold text-sm shadow-xl active:scale-95 transition-transform"
          style={{ backgroundColor: '#FF6B00' }}
        >
          <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h18M7 10h10M11 16h2" />
          </svg>
          Trier / Filtrer
          {(sortOrder !== 'none' || brandFilter !== null) && (
            <span className="bg-white text-[#FF6B00] rounded-full text-xs font-bold w-5 h-5 flex items-center justify-center ml-0.5">
              {(sortOrder !== 'none' ? 1 : 0) + (brandFilter !== null ? 1 : 0)}
            </span>
          )}
        </button>
      </div>

      {/* ── Mobile: bottom sheet Trier / Filtrer ────────────────────────────── */}
      {mobileSortFilterOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileSortFilterOpen(false)} />
          <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl max-h-[70vh] flex flex-col">
            <div className="sticky top-0 bg-white px-5 py-4 border-b flex items-center justify-between rounded-t-2xl">
              <span className="font-semibold">Trier / Filtrer</span>
              <button onClick={() => setMobileSortFilterOpen(false)} className="text-gray-400 hover:text-black text-2xl leading-none">×</button>
            </div>

            <div className="overflow-y-auto flex-1 px-5 py-4 space-y-6">

              {/* Section tri par prix */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-3">Trier par prix</p>
                <div className="flex flex-col gap-2">
                  {(['none', 'asc', 'desc'] as const).map(opt => (
                    <button
                      key={opt}
                      onClick={() => setSortOrder(opt)}
                      className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium border transition-colors ${
                        sortOrder === opt
                          ? 'border-[#FF6B00] bg-orange-50 text-[#FF6B00]'
                          : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {opt === 'none' && 'Par défaut'}
                      {opt === 'asc'  && 'Prix croissant ↑'}
                      {opt === 'desc' && 'Prix décroissant ↓'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Section filtre par marque — vкладка каталогу + є бренди */}
              {activeTab === 'catalog' && catalogBrands.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-3">Filtrer par marque</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setBrandFilter(null)}
                      className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                        brandFilter === null
                          ? 'bg-black text-white border-black'
                          : 'border-gray-300 text-gray-700 hover:border-gray-500'
                      }`}
                    >
                      Toutes
                    </button>
                    {catalogBrands.map(brand => (
                      <button
                        key={brand}
                        onClick={() => setBrandFilter(brand === brandFilter ? null : brand)}
                        className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                          brandFilter === brand
                            ? 'bg-black text-white border-black'
                            : 'border-gray-300 text-gray-700 hover:border-gray-500'
                        }`}
                      >
                        {brand}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Réinitialiser */}
              {(sortOrder !== 'none' || brandFilter !== null) && (
                <button
                  onClick={() => { setSortOrder('none'); setBrandFilter(null); }}
                  className="w-full py-3 text-sm text-red-500 hover:text-red-700 border border-red-200 rounded-xl transition-colors"
                >
                  Réinitialiser les filtres
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

// ─── DualSidebar — switches between StockSidebar and CatalogSidebar ──────────

interface SidebarProps {
  groupedCategories: GroupedCategory[];
  baseStockResults: StockProduct[];
  dbStockCounts: Record<number, number>;
  totalFromTecDoc: number;
  activeTecDocNodeId: number | null;
  activeDbParentId: number | null;
  activeDbChildId: number | null;
  expandedTecDocGroups: Set<string>;
  expandedDbGroups: Set<number>;
  showAllTecDocGroups: boolean;
  activeTab: "stock" | "catalog";
  onToggleTecDocGroup: (name: string) => void;
  onSelectTecDoc: (nodeId: number | null) => void;
  onClearTecDoc: () => void;
  onToggleDbGroup: (parentId: number) => void;
  onSelectDbParent: (parentId: number | null) => void;
  onSelectDbChild: (parentId: number, childId: number) => void;
  onClearDb: () => void;
  onStockBadgeClick: (dbCategoryId: number, e: React.MouseEvent) => void;
  onToggleShowAll: () => void;
}

function DualSidebar(props: SidebarProps) {
  if (props.activeTab === "stock") {
    return (
      <StockSidebar
        dbStockCounts={props.dbStockCounts}
        totalStock={props.baseStockResults.length}
        activeDbParentId={props.activeDbParentId}
        activeDbChildId={props.activeDbChildId}
        expandedDbGroups={props.expandedDbGroups}
        onSelectAll={props.onClearDb}
        onSelectParent={props.onSelectDbParent}
        onSelectChild={props.onSelectDbChild}
        onToggleParent={props.onToggleDbGroup}
      />
    );
  }
  return (
    <CatalogSidebar
      groupedCategories={props.groupedCategories}
      baseStockResults={props.baseStockResults}
      totalFromTecDoc={props.totalFromTecDoc}
      activeTecDocNodeId={props.activeTecDocNodeId}
      expandedGroups={props.expandedTecDocGroups}
      showAll={props.showAllTecDocGroups}
      onToggleGroup={props.onToggleTecDocGroup}
      onSelectChild={props.onSelectTecDoc}
      onSelectAll={props.onClearTecDoc}
      onToggleShowAll={props.onToggleShowAll}
      onStockBadgeClick={props.onStockBadgeClick}
    />
  );
}

// ─── StockSidebar — DB-category based, "En stock" tab ────────────────────────

function StockSidebar({
  dbStockCounts, totalStock,
  activeDbParentId, activeDbChildId, expandedDbGroups,
  onSelectAll, onSelectParent, onSelectChild, onToggleParent,
}: {
  dbStockCounts: Record<number, number>;
  totalStock: number;
  activeDbParentId: number | null;
  activeDbChildId: number | null;
  expandedDbGroups: Set<number>;
  onSelectAll: () => void;
  onSelectParent: (id: number) => void;
  onSelectChild: (parentId: number, childId: number) => void;
  onToggleParent: (id: number) => void;
}) {
  const visibleParents = DB_PARENT_CATEGORIES.filter(p => (dbStockCounts[p.id] ?? 0) > 0);

  return (
    <div className="rounded-2xl border border-gray-200 overflow-hidden bg-white">
      <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wide">
        Catégories en stock
      </div>

      <button
        onClick={onSelectAll}
        className={`w-full text-left px-4 py-3 text-sm flex items-center justify-between transition-colors ${
          activeDbParentId === null ? "bg-black text-white" : "hover:bg-gray-50"
        }`}
      >
        <span className="font-medium">Toutes catégories</span>
        <CountBadge count={totalStock} active={activeDbParentId === null} />
      </button>

      <div className="divide-y divide-gray-100 max-h-[calc(100vh-16rem)] overflow-y-auto">
        {visibleParents.map(parent => {
          const isExpanded  = expandedDbGroups.has(parent.id);
          const isParentActive = activeDbParentId === parent.id && activeDbChildId === null;
          const parentCount = dbStockCounts[parent.id] ?? 0;

          return (
            <div key={parent.id}>
              {/* Parent row */}
              <div className={`flex items-center transition-colors ${
                isParentActive ? "bg-black text-white" : "hover:bg-gray-50"
              }`}>
                <button
                  onClick={() => onSelectParent(parent.id)}
                  className="flex-1 text-left px-4 py-2.5 text-sm font-medium"
                >
                  {parent.name}
                </button>
                {UNIVERSAL_DB_PARENT_IDS.has(parent.id)
                  ? <span className="mr-2 rounded-full px-2 py-0.5 text-xs font-semibold bg-orange-100 text-orange-600">Universel</span>
                  : <CountBadge count={parentCount} active={isParentActive} />
                }
                <button
                  onClick={() => onToggleParent(parent.id)}
                  className="px-3 py-2.5 shrink-0"
                  aria-label={isExpanded ? "Réduire" : "Développer"}
                >
                  <span className={`text-xs inline-block transition-transform duration-150 ${isExpanded ? "rotate-90" : ""}`}>▶</span>
                </button>
              </div>

              {/* Children */}
              {isExpanded && (
                <div className="bg-gray-50">
                  {parent.childIds.map(childId => {
                    const childCount = dbStockCounts[childId] ?? 0;
                    if (childCount === 0) return null;
                    const isChildActive = activeDbParentId === parent.id && activeDbChildId === childId;
                    return (
                      <button
                        key={childId}
                        onClick={() => onSelectChild(parent.id, childId)}
                        className={`w-full text-left pl-8 pr-4 py-2 text-xs flex items-center gap-1.5 transition-colors ${
                          isChildActive ? "bg-[#FFE208] text-black" : "hover:bg-gray-100 text-gray-700"
                        }`}
                      >
                        <span className="shrink-0 opacity-50">•</span>
                        <span className="flex-1 line-clamp-1">{DB_CATEGORY_NAMES[childId] ?? `Cat. ${childId}`}</span>
                        <CountBadge count={childCount} active={isChildActive} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── CatalogSidebar — TecDoc-based, "À commander" tab ────────────────────────

function CatalogSidebar({
  groupedCategories, baseStockResults, totalFromTecDoc,
  activeTecDocNodeId, expandedGroups, showAll,
  onToggleGroup, onSelectChild, onSelectAll, onToggleShowAll, onStockBadgeClick,
}: {
  groupedCategories: GroupedCategory[];
  baseStockResults: StockProduct[];
  totalFromTecDoc: number;
  activeTecDocNodeId: number | null;
  expandedGroups: Set<string>;
  showAll: boolean;
  onToggleGroup: (name: string) => void;
  onSelectChild: (nodeId: number | null) => void;
  onSelectAll: () => void;
  onToggleShowAll: () => void;
  onStockBadgeClick: (dbCategoryId: number, e: React.MouseEvent) => void;
}) {
  const MAX_GROUPS = 10;
  const visible = showAll ? groupedCategories : groupedCategories.slice(0, MAX_GROUPS);
  // Histogramme categoryId → nb de produits, calculé UNE fois. Avant : un `.filter()` complet du stock
  // par sous-catégorie rendue, en pleine phase de rendu (O(catégories × stock) à chaque re-render).
  const stockCountByCat = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of baseStockResults) m.set(p.categoryId, (m.get(p.categoryId) ?? 0) + 1);
    return m;
  }, [baseStockResults]);

  return (
    <div className="rounded-2xl border border-gray-200 overflow-hidden bg-white">
      <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wide">
        Filtrer par pièce
      </div>

      <button
        onClick={onSelectAll}
        className={`w-full text-left px-4 py-3 text-sm flex items-center justify-between transition-colors ${
          activeTecDocNodeId === null ? "bg-black text-white" : "hover:bg-gray-50"
        }`}
      >
        <span className="font-medium">Toutes catégories</span>
        <CountBadge count={totalFromTecDoc} active={activeTecDocNodeId === null} />
      </button>

      <div className="divide-y divide-gray-100 max-h-[calc(100vh-16rem)] overflow-y-auto">
        {visible.map(group => {
          const isExpanded = expandedGroups.has(group.groupName);

          return (
            <div key={group.groupName}>
              {/* Group header */}
              <button
                onClick={() => onToggleGroup(group.groupName)}
                className="w-full text-left px-4 py-2.5 text-sm flex items-center gap-2 hover:bg-gray-50 transition-colors"
              >
                <span className={`text-xs shrink-0 transition-transform duration-150 ${isExpanded ? "rotate-90" : ""}`}>
                  ▶
                </span>
                <span className="flex-1 font-medium">{group.groupName}</span>
                <CountBadge count={group.totalCount} active={false} />
              </button>

              {/* Children */}
              {isExpanded && (
                <div className="bg-gray-50">
                  {/* copie avant tri : `.sort()` mute en place — trier `group.children` directement
                      modifiait le tableau issu de l'état `cachedGroups` PENDANT le rendu. */}
                  {[...group.children]
                    .sort((a, b) => b.count - a.count)
                    .map(child => {
                      const isActive    = activeTecDocNodeId === child.assemblyGroupNodeId;
                      const dbCatId     = TECDOC_TO_DB_CATEGORY[child.assemblyGroupName];
                      const stockBadge  = dbCatId != null ? (stockCountByCat.get(dbCatId) ?? 0) : 0;

                      return (
                        <div
                          key={child.assemblyGroupNodeId}
                          className={`flex items-center gap-1 pr-2 transition-colors ${
                            isActive ? "bg-blue-600 text-white" : "hover:bg-gray-100 text-gray-700"
                          }`}
                        >
                          <button
                            onClick={() => onSelectChild(child.assemblyGroupNodeId)}
                            className="flex-1 text-left pl-8 py-2 text-xs flex items-center gap-1.5 min-w-0"
                          >
                            <span className="shrink-0 opacity-50">•</span>
                            <span className="flex-1 line-clamp-2">{child.assemblyGroupName}</span>
                            <span className={`shrink-0 text-xs rounded-full px-1.5 py-0.5 ${
                              isActive ? "bg-white/20" : "bg-gray-200 text-gray-600"
                            }`}>
                              {child.count}
                            </span>
                          </button>
                          {stockBadge > 0 && dbCatId != null && (
                            <button
                              onClick={e => onStockBadgeClick(dbCatId, e)}
                              className="shrink-0 text-xs bg-[#FFE208]/20 text-[#5a4800] hover:bg-[#FFE208] hover:text-black px-1.5 py-0.5 rounded-full transition-colors font-medium"
                              title={`Voir en stock — ${DB_CATEGORY_NAMES[dbCatId] ?? ""}`}
                            >
                              {stockBadge} en stock
                            </button>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {groupedCategories.length > MAX_GROUPS && (
        <button
          onClick={onToggleShowAll}
          className="w-full px-4 py-3 text-xs text-blue-600 hover:text-blue-800 border-t border-gray-100 text-center"
        >
          {showAll
            ? "Voir moins"
            : `Voir ${groupedCategories.length - MAX_GROUPS} catégories supplémentaires`}
        </button>
      )}
    </div>
  );
}

// ─── CountBadge ───────────────────────────────────────────────────────────────

function CountBadge({ count, active }: { count: number; active: boolean }) {
  return (
    <span className={`shrink-0 text-xs rounded-full px-2 py-0.5 ${
      active ? "bg-white/20 text-white" : "bg-gray-100 text-gray-500"
    }`}>
      {count}
    </span>
  );
}

// ─── Vehicle Info Block ───────────────────────────────────────────────────────

function VehicleInfoBlock({
  vehicle, kTypeNumber, expanded, onToggle,
}: {
  vehicle: SearchResult["vehicle"];
  kTypeNumber: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  const d = vehicle.details;
  const rows: Array<[string, string]> = [];

  if (d) {
    if (d.constructionIntervalFrom) {
      const years = d.constructionIntervalTo
        ? `${d.constructionIntervalFrom} → ${d.constructionIntervalTo}`
        : `${d.constructionIntervalFrom} →`;
      rows.push(["Années", years]);
    }
    if (d.powerKw)
      rows.push(["Puissance", `${d.powerKw} kW / ${d.powerHp} ch`]);
    if (d.cylinderCapacityCcm)
      rows.push(["Cylindrée", `${d.cylinderCapacityCcm} cm³ / ${d.cylinderCapacityLiter} L`]);
    if (d.cylinders) {
      const cylVal = d.valves ? `${d.cylinders} cyl. / ${d.valves} soupapes` : `${d.cylinders} cyl.`;
      rows.push(["Cylindres", cylVal]);
    }
    if (d.fuelType)   rows.push(["Carburant",    d.fuelType]);
    if (d.bodyStyle)  rows.push(["Carrosserie",  d.bodyStyle]);
    if (d.driveType)  rows.push(["Transmission", d.driveType]);
    if (d.engineCode) rows.push(["Code moteur",  d.engineCode]);
  }
  rows.push(["kType TecDoc", String(kTypeNumber)]);

  const heading = d
    ? `${d.mfrName || vehicle.mfrName} ${d.vehicleModelSeriesName}`.trim()
    : vehicle.carName || vehicle.mfrName;

  return (
    <div className="mt-5 rounded-2xl border border-gray-200 bg-white overflow-hidden">
      <div className="px-5 py-4 flex items-center justify-between gap-4">
        <div>
          <p className="font-semibold text-base">{heading}</p>
          {d?.description && <p className="text-sm text-gray-500 mt-0.5">{d.description}</p>}
        </div>
        <button onClick={onToggle} className="md:hidden text-sm text-blue-600 underline shrink-0">
          {expanded ? "Masquer" : "Voir détails"}
        </button>
      </div>
      <div className={`border-t border-gray-100 ${expanded ? "block" : "hidden md:block"}`}>
        <dl className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 divide-y divide-gray-100 md:divide-y-0">
          {rows.map(([label, value]) => (
            <div key={label} className="px-4 py-3 border-b border-gray-100 last:border-b-0 md:border-b-0 md:border-r md:last:border-r-0">
              <dt className="text-xs text-gray-400 uppercase tracking-wide">{label}</dt>
              <dd className="mt-0.5 text-sm font-medium text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

// ─── Stock Product Card ───────────────────────────────────────────────────────

/**
 * Grille « En stock » — rendu INCRÉMENTAL. L'onglet rendait d'un coup TOUS les produits compatibles
 * (plus les catégories universelles, jamais filtrées par véhicule) : seul rendu non borné du parcours.
 * On n'affiche que les `STOCK_PAGE` premiers, le reste à la demande.
 * Le filtrage/tri reste appliqué à la liste COMPLÈTE (on ne coupe qu'à l'affichage) et le total annoncé
 * reste le vrai total → aucun changement de comportement, juste moins de DOM au premier rendu.
 */
const STOCK_PAGE = 24;
function StockGrid({ products }: { products: StockProduct[] }) {
  const [visible, setVisible] = useState(STOCK_PAGE);
  const shown = products.length <= visible ? products : products.slice(0, visible);
  const remaining = products.length - shown.length;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map(p => <StockProductCard key={p.id} product={p} />)}
      </div>
      {remaining > 0 && (
        <div className="mt-6 flex flex-col items-center gap-2">
          <button
            onClick={() => setVisible(v => v + STOCK_PAGE)}
            className="px-6 py-2.5 rounded-full border border-gray-300 text-sm font-medium text-gray-700 hover:border-gray-500 transition-colors"
          >
            Voir plus ({remaining})
          </button>
          <span className="text-xs text-gray-500">{shown.length} sur {products.length} pièces affichées</span>
        </div>
      )}
    </>
  );
}

function StockProductCard({ product }: { product: StockProduct }) {
  const total = product.quantityStore + product.quantityStock;
  return (
    <Link href={`/product/${product.slug}`} className="group">
      <article className="border-2 border-[#FFE208]/30 rounded-2xl p-4 flex flex-col gap-3 relative hover:shadow-lg transition-shadow bg-white h-full">
        <div className="absolute top-2 right-2 bg-[#FFE208] text-black text-xs px-2 py-1 rounded-lg font-semibold">
          {total} en stock
        </div>
        <div className="aspect-[4/3] rounded bg-white overflow-hidden flex items-center justify-center">
          {product.imageUrl ? (
            <Image src={product.imageUrl} alt={product.title} width={400} height={300}
              className="h-full w-full object-contain" />
          ) : (
            <span className="text-gray-400 text-sm">Photo indisponible</span>
          )}
        </div>
        <div className="flex-1">
          <h3 className="text-sm font-semibold line-clamp-2">{product.title}</h3>
          {product.sku && <p className="mt-1 text-xs text-gray-400">SKU: {product.sku}</p>}
          {product.compatibilityUncertain && (
            <span
              title="Vérifiez la référence avant de commander — contactez-nous en cas de doute."
              className="mt-1 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200"
            >
              À confirmer avant achat
            </span>
          )}
          <p className="mt-2 text-xl font-bold text-black">{product.price.toFixed(2)} €</p>
        </div>
        <span className="mt-auto block text-center rounded-xl px-4 py-2 bg-[#FFE208] text-black group-hover:bg-[#c9b400] transition-colors font-semibold text-sm">
          Voir le produit
        </span>
      </article>
    </Link>
  );
}

// ─── Catalog Article Card ─────────────────────────────────────────────────────

function CatalogArticleCard({ article }: { article: CatalogArticle }) {
  return (
    <article className="border rounded-2xl p-4 flex flex-col gap-3 bg-white hover:shadow-md transition-shadow h-full">
      <div className="aspect-[4/3] rounded bg-white overflow-hidden flex items-center justify-center">
        {article.imageUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={article.imageUrl} alt={article.genericArticleDescription}
            className="h-full w-full object-contain" />
        ) : (
          <div className="flex flex-col items-center justify-center gap-1.5 text-gray-300">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 7a2 2 0 00-2 2v7a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2M4 7l2-3h12l2 3M9 14a1 1 0 100-2 1 1 0 000 2zm6 0a1 1 0 100-2 1 1 0 000 2z" />
            </svg>
            <span className="text-xs text-gray-400">Image non disponible</span>
          </div>
        )}
      </div>
      <div className="flex-1">
        <h3 className="text-sm font-semibold line-clamp-2">
          {article.genericArticleDescription || article.articleNumber}
        </h3>
        <p className="mt-1 text-xs text-gray-500">{article.mfrName}</p>
        <p className="mt-0.5 text-xs text-gray-400 font-mono">{article.articleNumber}</p>
      </div>
      <button className="mt-auto rounded-xl px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 transition-colors text-sm font-medium">
        Commander
      </button>
    </article>
  );
}
