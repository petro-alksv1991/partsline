import BreadCrumbs from "@/components/common/BreadCrumbs";
import { prisma } from "@/lib/prisma";
import { searchStorefrontProductIds } from "@/lib/product-search";
import { STOREFRONT_MIN_QUERY_LEN } from "@/lib/storefront-search";
import Image from "next/image";
import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import AddToCartWithQty from "@/components/cart/AddToCartWithQty";
import { PriceUtils } from "@/utils/common/price.utils";
import { getUserRoleFromSession } from "@/actions/user.action";
import { getDiscountPercent } from "@/actions/discount.action";
import InStock from "@/components/category/InStock";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

export const dynamic = "force-dynamic";

const SEARCH_PAGE_SIZE = 20;

const SEARCH_SELECT = {
  id: true, slug: true, title: true, description: true,
  sku: true, code: true, price: true,
  quantityStore: true, quantityStock: true,
  images:   { select: { url: true }, take: 1, orderBy: { position: "asc" as const } },
  category: { select: { name: true } },
} as const;

type SearchProduct = {
  id: number; slug: string; title: string; description: string | null;
  sku: string | null; code: string | null; price: unknown;
  quantityStore: number; quantityStock: number;
  images: { url: string }[];
  category: { name: string } | null;
};

function getPageNumbers(totalPages: number, page: number): (number | "ellipsis")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages: (number | "ellipsis")[] = [1];
  if (page > 3) pages.push("ellipsis");
  for (let p = Math.max(2, page - 1); p <= Math.min(totalPages - 1, page + 1); p++) pages.push(p);
  if (page < totalPages - 2) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

export default async function SearchPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await props.searchParams;

  const q = (
    Array.isArray(searchParams.q)
      ? searchParams.q[0]
      : (searchParams.q ?? "")
  ).trim();

  const currentPage = Math.max(
    1,
    parseInt(typeof searchParams.page === "string" ? searchParams.page : "1", 10) || 1,
  );

  const hasQuery = q.length >= STOREFRONT_MIN_QUERY_LEN;

  let products: SearchProduct[] = [];
  let totalCount = 0;
  let totalPages = 1;
  let errorMsg = "";

  const [userRole, discountPercent] = await Promise.all([
    getUserRoleFromSession(),
    getDiscountPercent(),
  ]);

  try {
    if (hasQuery) {
      const found = await searchStorefrontProductIds(
        q,
        SEARCH_PAGE_SIZE,
        (currentPage - 1) * SEARCH_PAGE_SIZE,
        { includeTotal: true },
      );

      totalCount = found?.total ?? 0;
      totalPages = Math.max(1, Math.ceil(totalCount / SEARCH_PAGE_SIZE));

      if (found && found.ids.length > 0) {
        const rows = await prisma.product.findMany({
          where: { id: { in: found.ids } },
          select: SEARCH_SELECT,
        }) as SearchProduct[];
        const order = new Map(found.ids.map((id, index) => [id, index]));
        rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
        products = rows;
      }
    }
  } catch (e: unknown) {
    errorMsg = e instanceof Error ? e.message : "Erreur de recherche.";
  }

  function buildHref(page: number) {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (page > 1) sp.set("page", String(page));
    const qs = sp.toString();
    return `/search${qs ? `?${qs}` : ""}`;
  }

  return (
    <main className="max-w-7xl mx-auto px-4 py-8">
      <BreadCrumbs>
        / <span>Recherche</span>
      </BreadCrumbs>
      <h1 className="mt-3 text-3xl font-semibold">Recherche</h1>

      {!hasQuery && (
        <p className="mt-3 text-gray-600">
          Saisissez au moins 3 caractères : nom, code ou cross-code.
        </p>
      )}
      {errorMsg && <p className="mt-3 text-red-600">{errorMsg}</p>}

      {products.length > 0 && (
        <section className="mt-8">
          <p className="text-sm text-gray-600">
            <span className="font-semibold">{totalCount}</span> article{totalCount > 1 ? "s" : ""} trouvé{totalCount > 1 ? "s" : ""}
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => {
              const price = PriceUtils.getPrice(p.price, discountPercent, userRole);
              return (
                <article
                  key={p.id}
                  className="border rounded-2xl p-4 flex flex-col gap-3"
                >
                  <div className="aspect-4/3 rounded bg-gray-100 overflow-hidden flex items-center justify-center">
                    <Link href={`/product/${p.slug}`} className="h-full w-full">
                      {p.images.length > 0 ? (
                        <Image
                          src={p.images[0].url}
                          alt={p.title || "Товар"}
                          width={400}
                          height={300}
                          className="h-full w-full object-fill"
                        />
                      ) : (
                        <span className="text-gray-400 text-sm flex items-center justify-center h-full">
                          Photo indisponible
                        </span>
                      )}
                    </Link>
                  </div>
                  <div className="text-sm text-gray-600 flex flex-wrap gap-3">
                    {p.sku && (
                      <span>SKU: <b>{p.sku}</b></span>
                    )}
                    {p.code && (
                      <span>Code: <b>{p.code}</b></span>
                    )}
                    {p.category?.name && (
                      <span>Catégorie: <b>{p.category.name}</b></span>
                    )}
                  </div>
                  <Link href={`/product/${p.slug}`} className="hover:underline">
                    <h3 className="mt-1 text-lg font-semibold">{p.title}</h3>
                  </Link>
                  {p.description && (
                    <p className="text-sm text-gray-600 line-clamp-2 wrap-break-word">
                      {p.description}
                    </p>
                  )}
                  <div className="mt-auto flex flex-col gap-2">
                    <div className="text-2xl font-semibold">{price} €</div>
                    {(p.quantityStock > 0 || p.quantityStore > 0) && (
                      <InStock
                        quantityStock={p.quantityStock}
                        quantityStore={p.quantityStore}
                      />
                    )}
                    {p.quantityStore === 0 && p.quantityStock === 0 && (
                      <div className="flex flex-col gap-1">
                        <span className="inline-flex items-center rounded-full bg-red-100 px-3 py-1 text-xs text-red-800">
                          Fabriqué sur commande.
                        </span>
                        <span className="inline-flex items-center px-3 text-xs text-red-800">
                          Livraison sous 5 à 10 jours.
                        </span>
                      </div>
                    )}
                    <AddToCartWithQty
                      hideQty
                      variant="orange"
                      className="mt-0.5 whitespace-nowrap text-xs md:text-sm"
                      icon={<ShoppingCart className="size-3.5 md:size-4" />}
                      product={{
                        id:          String(p.id),
                        title:       p.title,
                        price,
                        image:       (p.images[0]?.url as string | undefined) || undefined,
                        description: p.description ?? undefined,
                        quantity:    p.quantityStore,
                      }}
                    />
                  </div>
                </article>
              );
            })}
          </div>

          {totalPages > 1 && (
            <Pagination className="mt-8">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href={buildHref(currentPage - 1)}
                    aria-disabled={currentPage === 1}
                    className={currentPage === 1 ? "pointer-events-none opacity-50" : ""}
                    text="Précédent"
                  />
                </PaginationItem>

                {getPageNumbers(totalPages, currentPage).map((pg, i) =>
                  pg === "ellipsis" ? (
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
                    aria-disabled={currentPage === totalPages}
                    className={currentPage === totalPages ? "pointer-events-none opacity-50" : ""}
                    text="Suivant"
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          )}
        </section>
      )}

      {products.length === 0 && hasQuery && (
        <p className="mt-6 text-gray-600">
          Aucun résultat trouvé. Essayez une autre requête.
        </p>
      )}
    </main>
  );
}
