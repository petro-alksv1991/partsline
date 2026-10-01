"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Spinner } from "@/components/ui/spinner";

interface AutocompleteProduct {
  id: number;
  title: string;
  slug: string;
  sku: string | null;
  code: string | null;
  images: { url: string }[];
}

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState<T>(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export default function SearchAutocomplete() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlQuery = pathname.startsWith("/search") ? (searchParams.get("q") ?? "") : "";
  const [query, setQuery] = useState(urlQuery);
  const [results, setResults] = useState<AutocompleteProduct[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debouncedQuery = useDebounce(query, 300);

  const closeDropdown = useCallback(() => {
    setIsOpen(false);
    setActiveIndex(-1);
  }, []);

  // Keep the field aligned with /search?q= when the address changes, and clear it
  // after leaving that page. Adjusting state during render avoids a sync effect.
  const syncKey = `${pathname}\n${urlQuery}`;
  const [syncedKey, setSyncedKey] = useState(syncKey);
  if (syncKey !== syncedKey) {
    setSyncedKey(syncKey);
    setQuery(pathname.startsWith("/search") ? urlQuery : "");
    setResults([]);
    setIsOpen(false);
    setActiveIndex(-1);
  }

  useEffect(() => {
    const q = debouncedQuery.trim();
    if (q.length < 3) {
      setResults([]);
      setIsOpen(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    fetch(`/api/search/autocomplete?q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const items: AutocompleteProduct[] = data.items ?? [];
        setResults(items);
        setIsOpen(items.length > 0);
        setActiveIndex(-1);
      })
      .catch(() => {
        if (!cancelled) setResults([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery]);

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        closeDropdown();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [closeDropdown]);

  const navigateToSearch = useCallback(() => {
    const q = query.trim();
    closeDropdown();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  }, [query, router, closeDropdown]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      closeDropdown();
      return;
    }
    if (e.key === "Enter") {
      if (activeIndex >= 0 && activeIndex < results.length) {
        closeDropdown();
        router.push(`/product/${results[activeIndex].slug}`);
      } else {
        navigateToSearch();
      }
      return;
    }
    if (!isOpen || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, -1));
    }
  };

  const searchIcon = (
    <button
      type="button"
      aria-label="Rechercher"
      title="Rechercher"
      onClick={navigateToSearch}
      className="ml-2 inline-flex shrink-0 items-center justify-center rounded-full p-2 text-white hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
      >
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
    </button>
  );

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex items-center w-full">
        <div className="relative flex-1 min-w-0">
          <input
            ref={inputRef}
            className={`border rounded-md px-3 py-1.5 w-full min-w-0 bg-white ${isLoading ? "pr-9" : ""}`}
            name="q"
            placeholder="Recherche"
            value={query}
            autoComplete="off"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => results.length > 0 && setIsOpen(true)}
            aria-label="Recherche de produit"
            aria-autocomplete="list"
            aria-expanded={isOpen}
            aria-busy={isLoading}
          />
          {isLoading && (
            <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center">
              <Spinner className="size-4 text-gray-400" />
            </div>
          )}

          {isOpen && (
            <div
              role="listbox"
              className="absolute top-full mt-1 left-0 right-0 z-50 rounded-lg border border-gray-200 bg-white shadow-lg overflow-hidden"
            >
              {isLoading && (
                <div className="px-4 py-3 text-sm text-gray-500">Recherche en cours…</div>
              )}

              {!isLoading && results.length === 0 && (
                <div className="px-4 py-3 text-sm text-gray-500">Aucun résultat trouvé.</div>
              )}

              {!isLoading && results.length > 0 && (
                <>
                  <ul className="max-h-72 overflow-y-auto divide-y divide-gray-100">
                    {results.map((product, index) => (
                      <li key={product.id} role="option" aria-selected={index === activeIndex}>
                        <Link
                          href={`/product/${product.slug}`}
                          onClick={closeDropdown}
                          onMouseEnter={() => setActiveIndex(index)}
                          className={`flex items-center gap-3 px-4 py-2.5 transition-colors ${
                            index === activeIndex ? "bg-blue-50" : "hover:bg-gray-50"
                          }`}
                        >
                          <div className="size-10 shrink-0 overflow-hidden rounded bg-gray-100 flex items-center justify-center">
                            {product.images[0]?.url ? (
                              <Image
                                src={product.images[0].url}
                                alt={product.title}
                                width={40}
                                height={40}
                                className="size-10 object-cover"
                              />
                            ) : (
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="size-5 text-gray-300"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={1.5}
                                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                                />
                              </svg>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-gray-900">
                              {product.title}
                            </p>
                            <p className="truncate text-xs text-gray-500">
                              {[product.sku && `SKU: ${product.sku}`, product.code && `Code: ${product.code}`]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>

                  <div className="border-t border-gray-100">
                    <Link
                      href={`/search?q=${encodeURIComponent(query.trim())}`}
                      onClick={closeDropdown}
                      className="flex w-full items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-blue-600 hover:bg-blue-50 transition-colors"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="size-4"
                      >
                        <circle cx="11" cy="11" r="8" />
                        <line x1="21" y1="21" x2="16.65" y2="16.65" />
                      </svg>
                      Voir tous les résultats
                    </Link>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
        {searchIcon}
      </div>
    </div>
  );
}
