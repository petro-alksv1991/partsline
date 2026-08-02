import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import BreadCrumbs from "@/components/common/BreadCrumbs";
import CategorySidebar from "@/components/category/CategorySidebar";
import CategoryProducts from "@/components/category/CategoryProducts";

export const dynamic = 'force-dynamic';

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
  const selectedCat = params.slug;
  const selectedSub =
    typeof searchParams?.sub === "string" ? (searchParams.sub as string) : "";
  const currentPage = Math.max(
    1,
    parseInt(typeof searchParams?.page === "string" ? searchParams.page : "1", 10) || 1,
  );

  // Сайдбар: кореневі категорії з підкатегоріями
  const roots = await prisma.category.findMany({
    where: { parentId: null },
    include: {
      children: {
        orderBy: [{ sort: "asc" }, { name: "asc" }],
        include: { _count: { select: { products: true, children: true } } },
      },
    },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
  });

  // T3: приховуємо порожні листові категорії (0 товарів і без дітей) з навігації.
  // Оборотно: лічильник рахується при кожному запиті — щойно з'явиться товар,
  // count > 0 і категорія автоматично повертається в навігацію.
  const isVisible = (c: { _count: { products: number; children: number } }) =>
    c._count.products > 0 || c._count.children > 0;
  const visibleRoots = roots.map(r => ({ ...r, children: r.children.filter(isVisible) }));

  // Поточна root-категорія
  const cat = await prisma.category.findUnique({
    where: { slug: selectedCat },
    include: { children: { orderBy: [{ sort: "asc" }, { name: "asc" }], include: { _count: { select: { products: true, children: true } } } } },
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <BreadCrumbs>
        <>
          / <span>{cat.name}</span>
        </>
      </BreadCrumbs>
      <h1 className="mt-3 text-3xl font-semibold">{cat.name}</h1>

      {/* Мобільна версія: посилання «назад» під заголовком */}
      <Link href="/" className="md:hidden flex items-center gap-1 text-sm text-gray-500 hover:text-black mt-2">
        <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Toutes les pièces auto
      </Link>

      <div className="mt-8 grid gap-6 md:grid-cols-12">
        {/* Сайдбар з категоріями (лише десктоп) */}
        <aside className="hidden md:block md:col-span-3 h-fit rounded-2xl border p-4 md:sticky md:top-4">
          <h3 className="text-base font-semibold">Catégories</h3>
          <CategorySidebar
            roots={visibleRoots}
            selectedCat={selectedCat}
            selectedSub={selectedSub}
          />
        </aside>

        <CategoryProducts
          slug={selectedCat}
          sub={selectedSub}
          currentPage={currentPage}
          subcategories={cat.children.filter(isVisible).map(c => ({
            slug:        c.slug,
            name:        c.name,
            description: c.description,
            image:       c.image ?? null,
          }))}
        />
      </div>
    </div>
  );
}
