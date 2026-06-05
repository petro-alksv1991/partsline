"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import BreadCrumbs from "@/components/common/BreadCrumbs";

interface TecDocArticle {
  dataSupplierId: number;
  articleNumber: string;
  mfrId: number;
  mfrName: string;
  genericArticleDescription: string;
  genericArticleId: number;
  legacyArticleId: number;
  imageUrl?: string;
}

interface StockProduct {
  id: number;
  sku: string | null;
  title: string;
  price: number;
  slug: string;
  quantityStore: number;
  quantityStock: number;
  imageUrl?: string;
}

interface PlateSearchResult {
  ok: boolean;
  kTypeNumber: number;
  vehicle: { carName: string; mfrName: string };
  totalFromTecDoc: number;
  catalogResults: TecDocArticle[];
  stockResults: StockProduct[];
}

export default function PlateSearchResultsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [results, setResults] = useState<PlateSearchResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [loadingPage, setLoadingPage] = useState(false);
  const [activeTab, setActiveTab] = useState<"stock" | "catalog">("stock");

  const plate = searchParams.get("plate");
  const storageKey = searchParams.get("key");

  useEffect(() => {
    console.log('[PlateSearchResults] Page loaded, plate:', plate, 'key:', storageKey);

    if (!plate) {
      console.log('[PlateSearchResults] No plate, redirecting to home');
      router.push("/");
      return;
    }

    // Try sessionStorage first (fast path)
    if (storageKey) {
      const storedResults = sessionStorage.getItem(storageKey);
      console.log('[PlateSearchResults] SessionStorage data:', storedResults ? 'found' : 'not found');

      if (storedResults) {
        try {
          const data = JSON.parse(storedResults) as PlateSearchResult;
          console.log('[PlateSearchResults] Using cached data from sessionStorage');
          setResults(data);
          setLoading(false);
          sessionStorage.removeItem(storageKey);
          return;
        } catch (err) {
          console.error('[PlateSearchResults] Parse error:', err);
        }
      }
    }

    // Fallback: Re-fetch the data from API
    console.log('[PlateSearchResults] Re-fetching data from API');
    async function fetchResults() {
      try {
        const response = await fetch("/api/search/plate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plate, page: 1 }),
        });

        const data = await response.json();

        if (!response.ok || !data.ok) {
          setError(data.error || "Erreur lors de la recherche");
          setLoading(false);
          return;
        }

        setResults(data);
        setCurrentPage(1);
        setLoading(false);
      } catch (err) {
        console.error('[PlateSearchResults] Fetch error:', err);
        setError("Erreur lors du chargement des résultats");
        setLoading(false);
      }
    }

    fetchResults();
  }, [plate, storageKey, router]);

  // Function to load a specific page of TecDoc catalog
  const loadPage = async (page: number) => {
    if (!plate || loadingPage) return;

    setLoadingPage(true);
    try {
      const response = await fetch("/api/search/plate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plate, page }),
      });

      const data = await response.json();

      if (response.ok && data.ok) {
        setResults(data);
        setCurrentPage(page);
        window.scrollTo({ top: document.getElementById('catalog-section')?.offsetTop || 0, behavior: 'smooth' });
      }
    } catch (err) {
      console.error('[PlateSearchResults] Page load error:', err);
    } finally {
      setLoadingPage(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-lg">Chargement des résultats...</div>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="max-w-7xl mx-auto px-4 py-8">
        <BreadCrumbs>
          <>
            / <span>Recherche par plaque</span>
          </>
        </BreadCrumbs>
        <div className="mt-6 p-4 rounded-lg bg-red-50 text-red-700">
          {error}
        </div>
        <Link
          href="/"
          className="mt-4 inline-block px-4 py-2 bg-black text-white rounded-xl"
        >
          Retour à l'accueil
        </Link>
      </main>
    );
  }

  if (!results) {
    return null;
  }

  // Calculate total pages for TecDoc catalog
  const perPage = 50;
  const totalPages = Math.ceil(results.totalFromTecDoc / perPage);
  const hasNextPage = currentPage < totalPages;
  const hasPrevPage = currentPage > 1;

  return (
    <main className="max-w-7xl mx-auto px-4 py-8">
      <BreadCrumbs>
        <>
          / <span>Recherche par plaque</span>
        </>
      </BreadCrumbs>

      {/* Vehicle Info Header */}
      <div className="mt-6">
        <h1 className="text-3xl font-semibold">
          Résultats pour {plate}
        </h1>
        <div className="mt-2 text-gray-600">
          <p>
            <strong>Véhicule:</strong> {results.vehicle.mfrName}{" "}
            {results.vehicle.carName}
          </p>
          <p>
            <strong>kType TecDoc:</strong> {results.kTypeNumber}
          </p>
          <p>
            <strong>Total catalogue TecDoc:</strong> {results.totalFromTecDoc} pièces
          </p>
        </div>
      </div>

      {/* Two Toggle Buttons */}
      <div className="mt-8 flex gap-4">
        <button
          onClick={() => setActiveTab("stock")}
          className={`px-6 py-3 rounded-xl font-semibold transition-colors ${
            activeTab === "stock"
              ? "bg-green-600 text-white"
              : "bg-gray-200 text-gray-700 hover:bg-gray-300"
          }`}
        >
          En stock [{results.stockResults.length}]
        </button>
        <button
          onClick={() => setActiveTab("catalog")}
          className={`px-6 py-3 rounded-xl font-semibold transition-colors ${
            activeTab === "catalog"
              ? "bg-green-600 text-white"
              : "bg-gray-200 text-gray-700 hover:bg-gray-300"
          }`}
        >
          À commander [{results.totalFromTecDoc}]
        </button>
      </div>

      {/* Content based on active tab */}
      {activeTab === "stock" ? (
        <section className="mt-8">
          {results.stockResults.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {results.stockResults.map((product) => (
                <StockProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-gray-50 border border-gray-200">
              <p className="text-gray-600">
                Aucune pièce en stock pour cette page. Essayez de naviguer vers d'autres pages du catalogue.
              </p>
            </div>
          )}
        </section>
      ) : (
        <section className="mt-8" id="catalog-section">
          {results.catalogResults.length > 0 ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {results.catalogResults.map((article) => (
                  <CatalogArticleCard key={article.articleNumber} article={article} />
                ))}
              </div>

              {/* Pagination */}
              {results.totalFromTecDoc > perPage && (
                <div className="mt-8 flex items-center justify-center gap-4">
                  <button
                    onClick={() => loadPage(currentPage - 1)}
                    disabled={!hasPrevPage || loadingPage}
                    className="px-4 py-2 rounded-xl border bg-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                  >
                    ← Page précédente
                  </button>

                  <div className="text-sm text-gray-600">
                    Page {currentPage} sur {totalPages}
                    {loadingPage && <span className="ml-2 text-blue-600">Chargement...</span>}
                  </div>

                  <button
                    onClick={() => loadPage(currentPage + 1)}
                    disabled={!hasNextPage || loadingPage}
                    className="px-4 py-2 rounded-xl border bg-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                  >
                    Page suivante →
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="p-6 rounded-xl bg-gray-50 border border-gray-200">
              <p className="text-gray-600">
                Aucun article TecDoc disponible pour cette page.
              </p>
            </div>
          )}
        </section>
      )}

      <div className="mt-8">
        <Link
          href="/"
          className="inline-block px-4 py-2 bg-black text-white rounded-xl hover:bg-gray-800"
        >
          Nouvelle recherche
        </Link>
      </div>
    </main>
  );
}

function StockProductCard({ product }: { product: StockProduct }) {
  const totalStock = product.quantityStore + product.quantityStock;

  return (
    <Link href={`/product/${product.slug}`}>
      <article className="border-2 border-green-200 rounded-2xl p-4 flex flex-col gap-3 relative hover:shadow-lg transition-shadow bg-white">
        {/* Stock badge */}
        <div className="absolute top-2 right-2 bg-green-600 text-white text-xs px-2 py-1 rounded-lg font-semibold">
          {totalStock} en stock
        </div>

        <div className="aspect-[4/3] rounded bg-gray-100 overflow-hidden flex items-center justify-center">
          {product.imageUrl ? (
            <Image
              src={product.imageUrl}
              alt={product.title}
              width={400}
              height={300}
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="text-gray-400 text-sm">Photo indisponible</span>
          )}
        </div>

        <div>
          <h3 className="text-lg font-semibold line-clamp-2">
            {product.title}
          </h3>
          <div className="mt-2 text-sm text-gray-600 space-y-1">
            {product.sku && (
              <p>
                <strong>SKU:</strong> {product.sku}
              </p>
            )}
            <p className="text-2xl font-bold text-green-700 mt-2">
              {product.price.toFixed(2)} €
            </p>
          </div>
        </div>

        <button className="mt-auto rounded-xl px-4 py-2 bg-green-600 text-white hover:bg-green-700 transition-colors font-semibold">
          Voir le produit
        </button>
      </article>
    </Link>
  );
}

function CatalogArticleCard({ article }: { article: TecDocArticle }) {
  return (
    <article className="border rounded-2xl p-4 flex flex-col gap-3 bg-white hover:shadow-md transition-shadow">
      <div className="aspect-[4/3] rounded bg-gray-100 overflow-hidden flex items-center justify-center">
        {article.imageUrl ? (
          <img
            src={article.imageUrl}
            alt={article.genericArticleDescription}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="text-gray-400 text-sm">Photo indisponible</span>
        )}
      </div>

      <div>
        <h3 className="text-lg font-semibold line-clamp-2">
          {article.genericArticleDescription}
        </h3>
        <div className="mt-2 text-sm text-gray-600 space-y-1">
          <p>
            <strong>Référence:</strong> {article.articleNumber}
          </p>
          <p>
            <strong>Fabricant:</strong> {article.mfrName}
          </p>
        </div>
      </div>

      <button className="mt-auto rounded-xl px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 transition-colors">
        Commander
      </button>
    </article>
  );
}
