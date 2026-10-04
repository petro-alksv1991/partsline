"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Combobox as ComboboxPrimitive } from "@base-ui/react";
import {
  Combobox,
  ComboboxContent,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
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

function productMeta(product: AutocompleteProduct) {
  return [product.sku && `SKU: ${product.sku}`, product.code && `Code: ${product.code}`]
    .filter(Boolean)
    .join(" · ");
}

export default function SearchAutocomplete() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlQuery = pathname.startsWith("/search") ? (searchParams.get("q") ?? "") : "";
  const [query, setQuery] = useState(urlQuery);
  const [results, setResults] = useState<AutocompleteProduct[]>([]);
  const [open, setOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const highlightedRef = useRef<AutocompleteProduct | undefined>(undefined);
  const debouncedQuery = useDebounce(query, 300);

  const closeDropdown = useCallback(() => {
    highlightedRef.current = undefined;
    setOpen(false);
  }, []);

  // Keep the field aligned with /search?q= when the address changes, and clear it
  // after leaving that page. Adjusting state during render avoids a sync effect.
  const syncKey = `${pathname}\n${urlQuery}`;
  const [syncedKey, setSyncedKey] = useState(syncKey);
  if (syncKey !== syncedKey) {
    setSyncedKey(syncKey);
    setQuery(pathname.startsWith("/search") ? urlQuery : "");
    setResults([]);
    highlightedRef.current = undefined;
    setOpen(false);
  }

  useEffect(() => {
    const q = debouncedQuery.trim();
    if (q.length < 3) {
      setResults([]);
      setIsLoading(false);
      setOpen(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    fetch(`/api/search/autocomplete?q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const items: AutocompleteProduct[] = data.items ?? [];
        highlightedRef.current = undefined;
        setResults(items);
        setOpen(items.length > 0);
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

  const navigateToSearch = useCallback(() => {
    const q = query.trim();
    closeDropdown();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  }, [query, router, closeDropdown]);

  function handleInputValueChange(nextValue: string, { reason }: { reason: string }) {
    // Combobox clears the field on blur when nothing is selected — keep the typed query.
    if (reason !== "input-change") return;
    setQuery(nextValue);
  }

  function handleValueChange(product: AutocompleteProduct | null) {
    if (!product) return;
    closeDropdown();
    router.push(`/product/${product.slug}`);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    if (highlightedRef.current) return;
    event.preventDefault();
    navigateToSearch();
  }

  const searchHref = `/search?q=${encodeURIComponent(query.trim())}`;

  return (
    <div className="relative w-full">
      <div className="flex w-full items-center">
        <Combobox
          items={results}
          itemToStringValue={(product: AutocompleteProduct) => product.title}
          filter={null}
          open={open}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) highlightedRef.current = undefined;
            setOpen(nextOpen);
          }}
          inputValue={query}
          onInputValueChange={handleInputValueChange}
          onValueChange={handleValueChange}
          onItemHighlighted={(product) => {
            highlightedRef.current = product;
          }}
          value={null}
          openOnInputClick={false}
        >
          <div className="relative min-w-0 flex-1">
            <ComboboxPrimitive.Input
              name="q"
              placeholder="Recherche"
              autoComplete="off"
              aria-label="Recherche de produit"
              aria-busy={isLoading}
              onKeyDown={handleKeyDown}
              onFocus={() => {
                if (results.length > 0) setOpen(true);
              }}
              className={`w-full min-w-0 rounded-md border bg-white px-3 py-1.5 ${isLoading ? "pr-9" : ""}`}
            />
            {isLoading && (
              <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center">
                <Spinner className="size-4 text-gray-400" />
              </div>
            )}
            <ComboboxContent
              sideOffset={4}
              className="min-w-(--anchor-width) rounded-lg border border-gray-200 bg-white text-gray-900 shadow-lg ring-0"
            >
              <ComboboxList className="max-h-72 divide-y divide-gray-100 p-0">
                {(product: AutocompleteProduct) => {
                  const meta = productMeta(product);
                  const imageUrl = product.images[0]?.url;

                  return (
                    <ComboboxItem
                      key={product.id}
                      value={product}
                      className="gap-3 rounded-none px-4 py-2.5 data-highlighted:bg-blue-50 data-highlighted:text-gray-900 hover:bg-gray-50 not-data-[variant=destructive]:data-highlighted:**:text-gray-900 [&>span:last-child]:hidden"
                    >
                      <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded bg-gray-100">
                        {imageUrl ? (
                          <Image
                            src={imageUrl}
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
                        <p className="truncate text-sm font-medium text-gray-900">{product.title}</p>
                        {meta ? (
                          <p className="truncate text-xs text-gray-500!">{meta}</p>
                        ) : null}
                      </div>
                    </ComboboxItem>
                  );
                }}
              </ComboboxList>
              <div className="border-t border-gray-100">
                <Link
                  href={searchHref}
                  onClick={closeDropdown}
                  className="flex w-full items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-blue-600 transition-colors hover:bg-blue-50"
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
            </ComboboxContent>
          </div>
        </Combobox>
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
      </div>
    </div>
  );
}
