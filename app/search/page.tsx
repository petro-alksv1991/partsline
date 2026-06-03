import BreadCrumbs from "@/components/common/BreadCrumbs";
import { prisma } from "@/lib/prisma";
import Image from "next/image";
import Link from "next/link";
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
import { PAGE_SIZE } from "@/utils/app-constants";

export const dynamic = "force-dynamic";

const MIN_CODE_LEN = 3;

function normalizePartCode(raw: string) {
  const s = (raw || "").toUpperCase().trim();
  const afterColon = s.includes(":") ? s.split(":").pop()! : s;
  return afterColon.replace(/\s/g, "").replace(/[^A-Z0-9]/g, "");
}

function extractCodesPairs(raw: string): { raw: string; norm: string }[] {
  if (!raw) return [];
  const src = raw.toUpperCase();
  const re = /:\s*([A-Z0-9][A-Z0-9._-]*)/g;
  const out: { raw: string; norm: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const rawCode = m[1].trim();
    if (!/\d/.test(rawCode)) continue;
    const norm = rawCode.replace(/[^A-Z0-9]/g, "");
    if (norm.length < MIN_CODE_LEN) continue;
    out.push({ raw: rawCode, norm });
  }
  const seen = new Set<string>();
  return out.filter(({ norm }) =>
    seen.has(norm) ? false : (seen.add(norm), true)
  );
}

export default async function SearchPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await props.searchParams;

  const [userRole, discountPercent] = await Promise.all([
    getUserRoleFromSession(),
    getDiscountPercent(),
  ]);

  const plate = (
    Array.isArray(searchParams.plate)
      ? searchParams.plate[0]
      : (searchParams.plate ?? "")
  ).trim();

  const currentPage = Math.max(
    1,
    parseInt(
      typeof searchParams.page === "string" ? searchParams.page : "1",
      10,
    ) || 1,
  );
  const skip = (currentPage - 1) * PAGE_SIZE;

  const codeRaw = plate.includes(":")
    ? plate.split(":").pop()!.trim().replace(/\s/g, "")
    : plate.replace(/\s/g, "");
  const codeNorm = normalizePartCode(plate);

  const colonPairs = plate.includes(":") ? extractCodesPairs(plate) : [];
  const colonRawList = Array.from(new Set(colonPairs.map((p) => p.raw)));

  const hasQuery = codeNorm.length > 0;

  let products: Awaited<
    ReturnType<
      typeof prisma.product.findMany<{ include: { images: true; category: true } }>
    >
  > = [];
  let totalCount = 0;
  let errorMsg = "";

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let where: any;

    if (colonPairs.length > 0) {
      // Strict "after-colon" mode: match only extracted codes, ignore brand prefix
      const ors = colonRawList.flatMap((r) => [
        { sku: { equals: r, mode: "insensitive" } },
        { code: { equals: r, mode: "insensitive" } },
      ]);
      if (ors.length) where = { OR: ors };
    } else if (hasQuery) {
      where = {
        OR: [
          { sku: { contains: codeRaw, mode: "insensitive" } },
          { code: { contains: codeRaw, mode: "insensitive" } },
          { crossCode: { contains: codeRaw, mode: "insensitive" } },
          { crossCode: { contains: codeNorm, mode: "insensitive" } },
        ],
      };
    }

    if (codeNorm.length >= MIN_CODE_LEN && colonPairs.length === 0) {
      const needle = `%${codeNorm}%`;
      const rows = await prisma.$queryRaw<{ id: number }[]>`
        SELECT id FROM "Product"
        WHERE REGEXP_REPLACE(UPPER("crossCode"), '[^A-Z0-9]', '', 'g') LIKE ${needle}
      `;
      if (rows.length > 0) {
        const ids = rows.map((r) => r.id);
        const idCondition = { id: { in: ids } };
        where = where ? { OR: [where, idCondition] } : idCondition;
      }
    }

    if (where) {
      [products, totalCount] = await Promise.all([
        prisma.product.findMany({
          where,
          include: { images: true, category: true },
          skip,
          take: PAGE_SIZE,
          orderBy: { title: "asc" },
        }),
        prisma.product.count({ where }),
      ]);
    }
  } catch (e: unknown) {
    errorMsg = e instanceof Error ? e.message : "Erreur de recherche.";
  }

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  function buildHref(page: number) {
    const sp = new URLSearchParams();
    if (plate) sp.set("plate", plate);
    if (page > 1) sp.set("page", String(page));
    const qs = sp.toString();
    return `/search${qs ? `?${qs}` : ""}`;
  }

  function getPageNumbers(): (number | "ellipsis")[] {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const pages: (number | "ellipsis")[] = [1];
    if (currentPage > 3) pages.push("ellipsis");
    for (let p = Math.max(2, currentPage - 1); p <= Math.min(totalPages - 1, currentPage + 1); p++) {
      pages.push(p);
    }
    if (currentPage < totalPages - 2) pages.push("ellipsis");
    pages.push(totalPages);
    return pages;
  }

  return (
    <main className="max-w-7xl mx-auto px-4 py-8">
      <BreadCrumbs>
        / <span>Recherche</span>
      </BreadCrumbs>
      <h1 className="mt-3 text-3xl font-semibold">Recherche</h1>

      {!hasQuery && (
        <p className="mt-3 text-gray-600">
          Saisissez le code/cross-code du produit, puis appuyez sur
          « Recherche ».
        </p>
      )}
      {errorMsg && <p className="mt-3 text-red-600">{errorMsg}</p>}

      {products.length > 0 && (
        <section className="mt-8">
          <div className="flex items-center gap-3 text-sm text-gray-600">
            <span>Nombre d&apos;articles trouvés :</span>
            <span className="font-semibold">{totalCount}</span>
          </div>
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
                      <span>
                        SKU: <b>{p.sku}</b>
                      </span>
                    )}
                    {p.code && (
                      <span>
                        Code: <b>{p.code}</b>
                      </span>
                    )}
                    {p?.category?.name && (
                      <span>
                        Catégorie: <b>{p.category.name}</b>
                      </span>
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
                      product={{
                        id: String(p.id),
                        title: p.title,
                        price,
                        image: (p.images[0]?.url as string | undefined) || undefined,
                        description: p?.description,
                        quantity: p.quantityStore,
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

                {getPageNumbers().map((p, i) =>
                  p === "ellipsis" ? (
                    <PaginationItem key={`ellipsis-${i}`}>
                      <PaginationEllipsis />
                    </PaginationItem>
                  ) : (
                    <PaginationItem key={p}>
                      <PaginationLink href={buildHref(p)} isActive={p === currentPage}>
                        {p}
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
