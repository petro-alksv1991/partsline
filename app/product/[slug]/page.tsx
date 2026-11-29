// app/product/[slug]/page.tsx
import Link from "next/link";
import type { Metadata } from "next";
import { CheckCircle2, Package } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PriceUtils } from "@/utils/common/price.utils";
import { getUserRoleFromSession } from "@/actions/user.action";
import { getDiscountPercent } from "@/actions/discount.action";
import GalleryOverview from "@/components/product/GalleryOverview";
import ProductSideIcon from "@/components/product/ProductSideIcon";
import Gallery from "@/components/product/Gallery";
import ProductAccordion from "@/components/product/ProductAccordion";
import ProductPurchase from "@/components/product/ProductPurchase";
import CopySkuButton from "@/components/product/CopySkuButton";
import BreadCrumbs from "@/components/common/BreadCrumbs";
import {
  extractProductBrand,
  getQuantity,
} from "@/utils/pages/product.helper";
import { serializeCrossCodes } from "@/lib/cross-codes";
import type { SimilarProduct } from "@/components/product/ProductAccordion";
import { preloadPhotos } from "@/lib/preload-photos";

export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const product = await prisma.product.findUnique({
    where: { slug: params.slug },
    include: { category: true, images: true },
  });

  if (!product) {
    return { title: "Produit introuvable | PARTSLINE" };
  }

  const catName = product.category?.name;
  const desc = product.description
    ? `${product.description.slice(0, 120)}…`
    : null;
  const description = [
    `${product.title}`,
    product.sku ? `— réf. ${product.sku}` : null,
    catName ? `| ${catName}` : null,
    desc ? `— ${desc}` : null,
    "Achetez en ligne chez PARTSLINE. Livraison rapide en Europe.",
  ]
    .filter(Boolean)
    .join(" ");

  const ogImage = product.images?.[0]?.url;

  return {
    title: `${product.title} | PARTSLINE — Achat pièces auto`,
    description,
    openGraph: {
      title: `${product.title} | PARTSLINE`,
      description,
      url: `https://partsline.net/product/${params.slug}`,
      siteName: "PARTSLINE",
      locale: "fr_FR",
      type: "website",
      ...(ogImage && { images: [{ url: ogImage }] }),
    },
  };
}

export default async function ProductPage(
  props: {
    params: Promise<{ slug: string }>;
  }
) {
  const params = await props.params;
  const userRole = await getUserRoleFromSession();
  const discountPercent = await getDiscountPercent();
  const product = await prisma.product.findUnique({
    where: { slug: params.slug },
    include: {
      images: true,
      category: { include: { parent: true } },
      crossCodes: { orderBy: { id: "asc" } },
    },
  });

  if (!product) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10">
        <h1 className="text-2xl font-semibold">Produit introuvable</h1>
        <p className="mt-2">
          Retourner à{" "}
          <Link href="/" className="text-primary underline">
            l'accueil
          </Link>
          .
        </p>
      </div>
    );
  }

  const category = product.category;
  const parentCategory = category?.parent ?? null;
  const categoryHref = parentCategory
    ? `/category/${parentCategory.slug}?sub=${category.slug}`
    : category
      ? `/category/${category.slug}`
      : null;
  const parentHref = parentCategory ? `/category/${parentCategory.slug}` : null;

  const price = PriceUtils.getPrice(product.price, discountPercent, userRole);
  const formattedPrice = price.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + " €";
  const qtyStock = getQuantity(product.quantityStock);
  const qtyStore = getQuantity(product.quantityStore);
  const brand = extractProductBrand(product.title);
  const sku = product.sku ?? product.code;
  preloadPhotos(product.images.map((image) => image.url));
  const similarProducts = await findSimilarProducts(
    product,
    discountPercent,
    userRole,
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 pb-28 md:py-8 md:pb-8">
      <BreadCrumbs>
        <>
          {parentCategory && parentHref && (
            <>
              {" / "}
              <Link href={parentHref} className="hover:underline">
                {parentCategory.name}
              </Link>
            </>
          )}
          {category && categoryHref && (
            <>
              {" / "}
              <Link href={categoryHref} className="hover:underline">
                {category.name}
              </Link>
            </>
          )}
          {" / "}
          <span className="text-foreground">{product.title}</span>
        </>
      </BreadCrumbs>
      {category && categoryHref && (
        <Link
          href={categoryHref}
          className="mt-2 flex w-fit items-center gap-1 text-sm text-gray-500 hover:text-black md:hidden"
        >
          <svg
            className="size-4 shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
            aria-hidden
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15 19l-7-7 7-7"
            />
          </svg>
          {category.name}
        </Link>
      )}
      <div className="mt-4 grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-10">
        <Gallery images={product.images} title={product.title} />

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="flex flex-col gap-1">
            {brand && (
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {brand}
              </p>
            )}
            <h1 className="text-2xl font-semibold md:text-3xl">
              {product.title}
            </h1>
            {sku && (
              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                <span>
                  Réf. : <span className="text-foreground">{sku}</span>
                </span>
                <CopySkuButton value={sku} />
              </div>
            )}
            <ProductSideIcon side={product.side} labeled className="h-14 md:h-16" />
          </div>

          {product.quantityStore === 0 && product.quantityStock === 0 && (
            <div className="flex flex-col gap-1">
              <div className="inline-flex w-fit items-center gap-2 rounded-full bg-destructive/10 px-3 py-1 text-xs text-destructive">
                Fabriqué sur commande.
              </div>
              <div className="text-xs text-destructive">
                Livraison sous 5 à 10 jours.
              </div>
            </div>
          )}

          {(product.quantityStore > 0 || product.quantityStock > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {product.quantityStore > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs text-green-800">
                  <CheckCircle2 className="size-3.5" />
                  En stock à Gonesse : {qtyStore}
                </span>
              )}
              {product.quantityStock > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-50 px-3 py-1 text-xs text-cyan-700">
                  <Package className="size-3.5" />
                  Entrepôt partenaire : {qtyStock}
                </span>
              )}
            </div>
          )}

          <div>
            <div className="text-3xl font-semibold">{formattedPrice}</div>
            <div className="mt-1 text-sm text-muted-foreground">TVA incluse</div>
          </div>

          <ProductPurchase
            formattedPrice={formattedPrice}
            product={{
              id: String(product.id),
              title: product.title ?? "Produit",
              price,
              image: product.images[0]?.url,
              sku: product.sku ?? undefined,
              slug: product.slug,
              code: product.code ?? undefined,
              description: product.description,
              quantity: product.quantityStore,
            }}
          />

          <ProductAccordion
            description={product.description}
            crossCode={serializeCrossCodes(product.crossCodes)}
            similarProducts={similarProducts}
            sku={product.sku}
            code={product.code}
            brand={brand}
          />
        </div>
      </div>
      <GalleryOverview images={product.images} title={product.title} />
    </div>
  );
}

const SIMILAR_LIMIT = 5;

const similarSelect = {
  id: true,
  slug: true,
  title: true,
  sku: true,
  code: true,
  price: true,
  images: {
    select: { url: true },
    take: 1,
    orderBy: { position: "asc" as const },
  },
} as const;

function isListingPhantom(product: {
  price: unknown;
  quantityStock: number;
  quantityStore: number;
}) {
  const price = PriceUtils.convertDecimalToNumber(product.price);
  return price === 0 || (product.quantityStock === 0 && product.quantityStore === 0);
}

function formatEuro(price: number) {
  return (
    price.toLocaleString("fr-FR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + " €"
  );
}

async function findSimilarProducts(
  product: {
    id: number;
    categoryId: number;
    createdAt: Date;
    price: unknown;
    quantityStock: number;
    quantityStore: number;
  },
  discountPercent: number,
  userRole: Awaited<ReturnType<typeof getUserRoleFromSession>>,
): Promise<SimilarProduct[]> {
  const listingOrder = [{ createdAt: "desc" as const }, { id: "desc" as const }];
  const activeInCategory = {
    categoryId: product.categoryId,
    isActive: true,
    id: { not: product.id },
  };
  const afterCurrent = {
    OR: [
      { createdAt: { lt: product.createdAt } },
      { createdAt: product.createdAt, id: { lt: product.id } },
    ],
  };
  const realFilter = {
    price: { gt: 0 },
    OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }],
  };
  const phantomFilter = {
    OR: [{ price: { equals: 0 } }, { quantityStock: 0, quantityStore: 0 }],
  };

  const currentIsPhantom = isListingPhantom(product);
  const realRows = currentIsPhantom
    ? []
    : await prisma.product.findMany({
        where: { AND: [activeInCategory, realFilter, afterCurrent] },
        orderBy: listingOrder,
        take: SIMILAR_LIMIT,
        select: similarSelect,
      });

  const remaining = SIMILAR_LIMIT - realRows.length;
  const phantomRows =
    remaining > 0
      ? await prisma.product.findMany({
          where: {
            AND: [
              activeInCategory,
              phantomFilter,
              ...(currentIsPhantom ? [afterCurrent] : []),
            ],
          },
          orderBy: listingOrder,
          take: remaining,
          select: similarSelect,
        })
      : [];

  return [...realRows, ...phantomRows].map((item) => ({
    id: item.id,
    slug: item.slug,
    title: item.title,
    sku: item.sku ?? item.code,
    imageUrl: item.images[0]?.url ?? null,
    priceLabel: formatEuro(
      PriceUtils.getPrice(item.price, discountPercent, userRole),
    ),
  }));
}
