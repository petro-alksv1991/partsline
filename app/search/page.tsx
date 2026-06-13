import BreadCrumbs from "@/components/common/BreadCrumbs";
import { prisma } from "@/lib/prisma";
import Image from "next/image";
import Link from "next/link";
import AddToCartWithQty from "@/components/cart/AddToCartWithQty";
import { PriceUtils } from "@/utils/common/price.utils";
import { getUserRoleFromSession } from "@/actions/user.action";
import { getDiscountPercent } from "@/actions/discount.action";
import InStock from "@/components/category/InStock";

export const dynamic = "force-dynamic";

// Поля для шаблону — уникаємо SELECT *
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

// Score de pertinence : 3 = exact, 2 = préfixe, 1 = contient + boost marque ALL-CAPS
function scoreProduct(p: SearchProduct, q: string): number {
  const qLow = q.toLowerCase();
  const t    = (p.title ?? "").toLowerCase();
  const c    = (p.code  ?? "").toLowerCase();
  const s    = (p.sku   ?? "").toLowerCase();

  let score: number;
  if (t === qLow || c === qLow || s === qLow)
    score = 3;
  else if (t.startsWith(qLow) || c.startsWith(qLow) || s.startsWith(qLow))
    score = 2;
  else
    score = 1;

  // Boost si q correspond exactement à un mot ALL-CAPS dans le titre (marque)
  const qUp = q.toUpperCase();
  if ((p.title ?? "").split(/\s+/).some(w => w === qUp)) score += 1;

  return score;
}

export default async function SearchPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await props.searchParams;

  const q = (
    Array.isArray(searchParams.plate)
      ? searchParams.plate[0]
      : (searchParams.plate ?? "")
  ).trim();

  const hasQuery = q.length >= 2;

  let products: SearchProduct[] = [];
  let totalCount = 0;
  let errorMsg = "";

  const [userRole, discountPercent] = await Promise.all([
    getUserRoleFromSession(),
    getDiscountPercent(),
  ]);

  try {
    if (hasQuery) {
      // Одна запита Prisma — fetch 100, сортуємо по релевантності в пам'яті
      const rows = await prisma.product.findMany({
        where: {
          isActive: true,
          OR: [
            { title:       { contains: q, mode: "insensitive" as const } },
            { code:        { contains: q, mode: "insensitive" as const } },
            { sku:         { contains: q, mode: "insensitive" as const } },
            { crossCode:   { contains: q, mode: "insensitive" as const } },
            { description: { contains: q, mode: "insensitive" as const } },
          ],
        },
        select: SEARCH_SELECT,
        take:   100,
      }) as SearchProduct[];

      rows.sort((a, b) => scoreProduct(b, q) - scoreProduct(a, q));

      totalCount = rows.length;
      products   = rows.slice(0, 50);
    }
  } catch (e: unknown) {
    errorMsg = e instanceof Error ? e.message : "Erreur de recherche.";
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
            {totalCount > 50 && (
              <span className="text-gray-400">— affichage des 50 plus pertinents</span>
            )}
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
