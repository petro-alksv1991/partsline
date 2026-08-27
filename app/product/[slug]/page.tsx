// app/product/[slug]/page.tsx
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import ProductTabs from "@/components/product/ProductTabs";
import { PriceUtils } from "@/utils/common/price.utils";
import { getUserRoleFromSession } from "@/actions/user.action";
import { getDiscountPercent } from "@/actions/discount.action";
import GalleryOverview from "@/components/product/GalleryOverview";
import Gallery from "@/components/product/Gallery";
import { getQuantity } from "@/utils/pages/product.helper";
import AddToCartWithQty from "@/components/cart/AddToCartWithQty";
import BreadCrumbs from "@/components/common/BreadCrumbs";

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
      category: true,
    },
  });

  if (!product) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10">
        <h1 className="text-2xl font-semibold">Produit introuvable</h1>
        <p className="mt-2">
          Retourner à{" "}
          <Link href="/" className="text-blue-600 underline">
            l'accueil
          </Link>
          .
        </p>
      </div>
    );
  }

  const price = PriceUtils.getPrice(product.price, discountPercent, userRole);
  const qtyStock = getQuantity(product.quantityStock);
  const qtyStore = getQuantity(product.quantityStore);
  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <BreadCrumbs>
        <>
          {product.category && (
            <>
              {" / "}
              <Link
                href={`/category/${product.category.slug}`}
                className="hover:underline"
              >
                {product.category.name}
              </Link>
            </>
          )}
          {" / "}
          <span>{product.title}</span>
        </>
      </BreadCrumbs>
      <div className="mt-4 grid gap-8 md:grid-cols-12">
        <Gallery images={product.images} title={product.title} />

        <div className="md:col-span-7">
          <h1 className="text-2xl md:text-3xl font-semibold">
            {product.title}
          </h1>
          <div className="mt-2 text-sm text-gray-600 flex flex-wrap gap-4">
            <span>
              SKU: <b>{product.sku}</b>
            </span>
            {product.category?.name && (
              <span>
                Catégorie: <b>{product.category.name}</b>
              </span>
            )}
          </div>


          {product.quantityStore === 0 && product.quantityStock === 0 && (
            <div>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-red-100 px-3 py-1 text-red-800 text-xs">
                Fabriqué sur commande.
              </div>
              <div className="mt-4 inline-flex items-center gap-2 px-3 text-red-800 text-xs">
                Livraison sous 5 à 10 jours.
              </div>
            </div>
          )}

          {product.quantityStock > 0 && (
            <div className="flex items-center rounded-full bg-green-100 px-3 py-1 text-green-800 text-xs w-fit mt-2">
              Entrepôt de transit: {qtyStock}
            </div>
          )}

          {(product.quantityStore > 0) && (
            <>
              <div className="flex items-center rounded-full bg-green-100 px-3 py-1 text-green-800 text-xs w-fit mt-2">
                En stock: {qtyStore}
              </div>
              <div className="mt-2">
                <table className="border w-[18%] border-collapse">
                  <thead className="border">
                    <tr>
                      <th className="border p-[8px] text-left">Ville</th>
                    </tr>
                  </thead>
                  <tbody className="border">
                    <tr>
                      <td className="border p-[8px] text-left text-gray-600">
                        Gonesse
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="mt-4 text-3xl font-semibold">{price} euro</div>
          <div className="mt-1 text-sm text-gray-600">
            Hors frais de livraison
          </div>
          <div className="mt-6 max-w-sm space-y-3">
            {/* Кількість з кнопками ± */}
            <AddToCartWithQty
              label="Quantité"
              product={{
                id: String(product.id),
                title: product.title ?? "Produit",
                price,
                image: product?.images[0]?.url ?? undefined,
                sku: (product as any).sku ?? undefined,
                slug: (product as any).slug,
                code: (product as any).code ?? undefined,
                description: product?.description,
                quantity: product.quantityStore,
              }}
            />
          </div>
          <div className="mt-8">
            <h2 className="text-lg font-semibold">Description</h2>
            <div className="mt-2 text-sm">
              {product.description ? (
                <p className="whitespace-pre-wrap">{product.description}</p>
              ) : (
                <span className="text-gray-500">Description indisponible.</span>
              )}
            </div>
          </div>
      
        </div>
      </div>
      <ProductTabs
        description={product?.longDescription}
        crossCode={product?.crossCode}
      />
      <GalleryOverview images={product.images} title={product.title} />
    </div>
  );
}
