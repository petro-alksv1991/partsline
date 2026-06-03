import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import AddToCartWithQty from "@/components/cart/AddToCartWithQty";
import { prisma } from "@/lib/prisma";
import { PriceUtils } from "@/utils/common/price.utils";
import { getUserRoleFromSession } from "@/actions/user.action";
import { getDiscountPercent } from "@/actions/discount.action";
import InStock from "@/components/category/InStock";
import BreadCrumbs from "@/components/common/BreadCrumbs";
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

export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const cat = await prisma.category.findUnique({
    where: { slug: params.slug },
    include: { children: true },
  });

  if (!cat) {
    return { title: "Catégorie introuvable | PARTSLINE" };
  }

  const subs = cat.children.map((c) => c.name).join(", ");
  const description = subs
    ? `Achetez ${cat.name} en ligne chez PARTSLINE : ${subs}. Grandes marques, prix compétitifs. Livraison rapide en Europe.`
    : `Achetez ${cat.name} en ligne chez PARTSLINE. Grandes marques, prix compétitifs. Livraison rapide en Europe.`;

  return {
    title: `${cat.name} | PARTSLINE — Pièces auto en ligne`,
    description,
    openGraph: {
      title: `${cat.name} | PARTSLINE`,
      description,
      url: `https://partsline.net/category/${params.slug}`,
      siteName: "PARTSLINE",
      locale: "fr_FR",
      type: "website",
    },
  };
}

export default async function CategoryPage(
  props: {
    params: Promise<{ slug: string }>;
    searchParams?: Promise<Record<string, string | string[] | undefined>>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const userRole = await getUserRoleFromSession();
  const discountPercent = await getDiscountPercent();
  const selectedCat = params.slug;
  const selectedSub =
    typeof searchParams?.sub === "string" ? (searchParams.sub as string) : "";
  const currentPage = Math.max(
    1,
    parseInt(typeof searchParams?.page === "string" ? searchParams.page : "1", 10) || 1,
  );
  const skip = (currentPage - 1) * PAGE_SIZE;

  // Сайдбар: кореневі категорії з підкатегоріями
  const roots = await prisma.category.findMany({
    where: { parentId: null },
    include: { children: { orderBy: [{ sort: "asc" }, { name: "asc" }] } },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
  });

  // Поточна root-категорія
  const cat = await prisma.category.findUnique({
    where: { slug: selectedCat },
    include: { children: true },
  });

  if (!cat) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-10">
        <h1 className="text-2xl font-semibold">Catégorie introuvable</h1>
        <p className="mt-2">
          Retourner à{" "}
          <Link href="/" className="text-blue-600 underline">
            l'accueil
          </Link>
          .
        </p>
      </main>
    );
  }

  const productWhere = selectedSub
    ? { category: { slug: selectedSub } }
    : {
        OR: [
          { category: { slug: selectedCat } },
          { category: { parent: { slug: selectedCat } } },
        ],
      };

  const [products, totalCount] = await Promise.all([
    prisma.product.findMany({
      where: productWhere,
      orderBy: [{ createdAt: "desc" }],
      include: { images: true },
      skip,
      take: PAGE_SIZE,
    }),
    prisma.product.count({ where: productWhere }),
  ]);

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  function buildHref(page: number) {
    const sp = new URLSearchParams();
    if (selectedSub) sp.set("sub", selectedSub);
    if (page > 1) sp.set("page", String(page));
    const qs = sp.toString();
    return `/category/${selectedCat}${qs ? `?${qs}` : ""}`;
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
    <div className="mx-auto max-w-7xl px-4 py-10">
      <BreadCrumbs>
        <>
          / <span>{cat.name}</span>
        </>
      </BreadCrumbs>
      <h1 className="mt-3 text-3xl font-semibold">{cat.name}</h1>

      <div className="mt-8 grid gap-6 md:grid-cols-12">
        {/* LEFT: sidebar with categories & subcategories */}
        <aside className="hidden md:block md:col-span-3 h-fit rounded-2xl border p-4 md:sticky md:top-24">
          <h3 className="text-base font-semibold">Catégories</h3>
          <div className="mt-3 divide-y">
            {roots.map((c) => {
              const active = c.slug === selectedCat;
              return (
                <div key={c.slug} className="py-3">
                  <Link
                    href={`/category/${c.slug}`}
                    className={`block text-sm font-medium ${active ? "text-black" : "text-gray-700 hover:text-black"
                      }`}
                  >
                    {c.name}
                  </Link>
                  {!!c.children.length && (
                    <ul className="mt-2 space-y-1">
                      {c.children.map((sub) => {
                        const isSubActive = active && selectedSub === sub.slug;
                        return (
                          <li
                            key={sub.slug}
                            className="flex items-center justify-between gap-2"
                          >
                            <Link
                              href={`/category/${c.slug}?sub=${sub.slug}`}
                              className={`text-sm ${isSubActive
                                ? "text-black"
                                : "text-gray-600 hover:text-black"
                                }`}
                            >
                              {sub.name}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        <div className="md:col-span-9">
          <div className="flex items-center gap-3 text-sm text-gray-600">
            <span>Nombre d’articles trouvés :</span>
            <span className="font-semibold">{totalCount}</span>
          </div>

          <div className="mt-6 space-y-6">
            {products.map((p, index) => {
              const price = PriceUtils.getPrice(
                p.price,
                discountPercent,
                userRole,
              );
              return (
                <article
                  key={p.id}
                  className="grid gap-4 rounded-2xl border p-4 md:grid-cols-[160px_1fr_220px]"
                >
                  <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded bg-gray-100">
                    <Link
                      href={`/product/${p.slug}`}
                      className="h-full w-full">
                      {p.images?.length > 0 ? (
                        <Image
                          src={p.images[0].url}
                          alt={p.title}
                          fill
                          sizes="(min-width: 768px) 160px, 100vw"
                          priority={index === 0}
                        />
                      ) : (
                        <span className="text-sm text-gray-400">
                          Photo indisponible
                        </span>
                      )}
                    </Link>
                  </div>
                  <div>
                    <div className="flex flex-wrap gap-4 text-sm text-gray-600">
                      {p.code && (
                        <span>
                          Code: <b>{p.code}</b>
                        </span>
                      )}
                    </div>
                    <Link
                      href={`/product/${p.slug}`}
                      className="text-base font-semibold hover:underline"
                    >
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
                      <div className="text-2xl font-semibold">{price} €</div>
                    </div>

                    <div className="mt-3 flex flex-col items-end gap-1 md:flex-row md:items-center md:justify-end md:gap-3">
                      {(p.quantityStock > 0 || p.quantityStore > 0) && (
                        <InStock
                          quantityStock={p.quantityStock}
                          quantityStore={p.quantityStore}
                        />
                      )}
                      {(p.quantityStore === 0 && p.quantityStock === 0) && (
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
                          id: String(p.id),
                          title: p.title,
                          price,
                          image:
                            (p.images[0]?.url as string | undefined) ||
                            undefined,
                          description: p?.description,
                          quantity: p.quantityStore
                        }}
                      />
                    </div>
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
        </div>
      </div>
    </div>
  );
}
