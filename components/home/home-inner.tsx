"use client";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Package } from "lucide-react";
import { BRANDS } from "@/components/common/Brands";
import { VehicleSearchWidget } from "@/components/search/VehicleSearchForms";
import { BannerCarousel } from "@/components/home/banner-carousel";
import { CategoryShortcuts } from "@/components/home/category-shortcuts";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
applyGoogleTranslateFix();

export type UICategory = {
  title: string;
  slug: string;
  image?: string | null;
  description?: string | null;
  items: UICategory[];
  icon?: ReactNode;
  name?: string;
};

export type ContactInfo = {
  title: string;
  subtitle?: string | null;
  phone?: string | null;
  email?: string | null;
};

type Props = {
  cats: UICategory[];
  contact: ContactInfo | null;
};

export function HomeInner({ cats, contact }: Props) {
  return (
    <div className="min-h-screen bg-white text-gray-900">
      <CategoryShortcuts />
      <BannerCarousel />

      <section className="max-w-7xl mx-auto px-4 py-8">
        <h1 className="text-2xl md:text-3xl font-semibold">
          Trouvez vos pièces
        </h1>
        <p className="text-gray-600 mt-1">
          EUR • Recherche par immatriculation, VIN ou véhicule
        </p>
        <div className="mt-5 grid gap-6 md:grid-cols-3">
          {/* Віджет пошуку авто */}
          <div className="md:col-span-2">
            <VehicleSearchWidget />
          </div>

          {/* Картка контактів */}
          <aside className="border rounded-2xl p-4 h-fit md:sticky md:top-4">
            <h3 className="text-lg font-semibold">{contact?.title ?? ""}</h3>
            <p className="mt-1 text-sm text-gray-600">
              {contact?.subtitle ?? ""}
            </p>

            <div className="mt-4">
              <div className="text-xs uppercase text-gray-500">Téléphone</div>
              <a
                href={
                  contact?.phone
                    ? `tel:${contact.phone.replace(/\s+/g, "")}`
                    : ""
                }
                className="text-base md:text-lg font-semibold text-gray-900"
              >
                {contact?.phone ?? ""}
              </a>
            </div>

            <div className="mt-3">
              <div className="text-xs uppercase text-gray-500">Email</div>
              <a
                href={contact?.email ? `mailto:${contact.email}` : "#"}
                className="text-base font-medium text-gray-900"
              >
                {contact?.email ?? ""}
              </a>
            </div>
          </aside>
        </div>
      </section>

      <section id="toutes-les-pieces" className="max-w-7xl mx-auto px-4 pb-12">
        <h2 className="text-2xl md:text-3xl font-semibold">
          Toutes nos pièces auto, pièces détachées
        </h2>
        <p className="text-orange-600 font-semibold mt-1">
          Pièces détachées automobile par famille de produit
        </p>

        <div className="mt-6 grid gap-4 md:gap-6 md:grid-cols-2 lg:grid-cols-4">
          {cats.map((cat, index) => {
            const subListId = `home-sub-${cat.slug}`;

            return (
              <article
                key={cat.slug}
                className="rounded-2xl bg-white p-4 shadow-md md:border md:shadow-none"
              >
                <Link
                  href={`/category/${cat.slug}`}
                  className="md:hidden flex items-center gap-4"
                >
                  <div className="relative h-24 w-[42%] shrink-0">
                    {cat.image ? (
                      <Image
                        src={cat.image}
                        alt={cat.title}
                        fill
                        priority={index === 0}
                        sizes="42vw"
                        style={{ objectFit: "contain", objectPosition: "center left" }}
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-orange-600">
                        {cat.icon ?? <Package size={32} strokeWidth={1.5} />}
                      </div>
                    )}
                  </div>
                  <h3 className="min-w-0 flex-1 text-right text-base font-bold leading-snug text-gray-900">
                    {cat.title}
                  </h3>
                </Link>

                {cat.description && (
                  <p className="md:hidden mt-2 text-sm text-gray-600 leading-relaxed">
                    {cat.description}
                  </p>
                )}

                <div className="hidden md:block">
                  <div className="mb-3 relative h-40 rounded-lg bg-gray-100 overflow-hidden">
                    {cat.image ? (
                      <Image
                        src={cat.image}
                        alt={cat.title}
                        fill
                        priority={index === 0}
                        sizes="(min-width: 1024px) 25vw, 50vw"
                        style={{ objectFit: "fill" }}
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center">
                        {cat.icon}
                      </div>
                    )}
                  </div>
                  <h3 className="text-orange-600 font-semibold uppercase text-sm">
                    <span>{cat.title}</span>
                  </h3>
                </div>

                <ul
                  id={subListId}
                  className="mt-3 hidden space-y-2 text-sm md:block"
                >
                  {cat.items.map((it) => (
                    <li
                      key={it.slug}
                      className="flex items-start justify-between gap-2"
                    >
                      <Link
                        href={`/category/${cat.slug}?sub=${it.slug}`}
                        className="hover:underline"
                      >
                        {it.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      <section
        aria-labelledby="brands-heading"
        className="max-w-7xl mx-auto px-4 pb-12"
      >
        <h2 id="brands-heading" className="text-xl sm:text-2xl font-semibold">
          Pièces détachées de grandes marques
        </h2>
        <ul className="mt-6 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4">
          {BRANDS.map((b, i) => (
            <li
              key={b.name}
              className="flex items-center justify-center rounded-xl border bg-white py-4 px-3 shadow-sm"
              title={b.name}
            >
              <Image
                src={b.src}
                alt={b.name}
                width={254}
                height={186}
                className="h-10 md:h-12 lg:h-14 w-auto object-contain"
                sizes="(min-width: 1024px) 12.5vw, (min-width: 640px) 25vw, 50vw"
                priority={i === 0}
              />
            </li>
          ))}
        </ul>
      </section>

      <footer className="py-10 text-center text-sm text-gray-500">
        <Link href="/about" className="text-blue-700 hover:underline">
          Qui Sommes Nous
        </Link>
        <span className="mx-2 text-gray-400">•</span>
        <Link href="/livraison" className="hover:text-blue-700">
          Informations Livraison
        </Link>
        <span className="mx-2 text-gray-400">•</span>© PARTSLINE
      </footer>
    </div>
  );
}

