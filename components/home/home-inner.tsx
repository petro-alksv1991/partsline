"use client";
import Image from "next/image";
import Link from "next/link";
import { useCallback, type ReactNode } from "react";
import { BRANDS } from "@/components/common/Brands";
import { useVehicle, type SelectedVehicle } from "@/context/VehicleContext";
import VehicleInfoCard from "@/components/VehicleInfoCard";
import { VehicleSearchPanel } from "@/components/search/VehicleSearchForms";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
applyGoogleTranslateFix();

export type UICategory = {
  title: string;
  slug: string;
  image?: string | null;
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
  const { selectedVehicle, setVehicle } = useVehicle();

  const handleVehicleFound = useCallback((vehicle: SelectedVehicle) => {
    setVehicle(vehicle);
  }, [setVehicle]);

  return (
    <div className="min-h-screen bg-white text-gray-900">
      <section className="max-w-7xl mx-auto px-4 py-8">
        <h1 className="text-2xl md:text-3xl font-semibold">
          Trouvez vos pièces
        </h1>
        <p className="text-gray-600 mt-1">
          EUR • Recherche par immatriculation, VIN, véhicule ou référence
        </p>
        <div className="mt-5 grid gap-6 md:grid-cols-3">
          {/* LEFT: vehicle card or search */}
          <div className="md:col-span-2">
            {selectedVehicle ? (
              <VehicleInfoCard />
            ) : (
              <VehicleSearchPanel onFound={handleVehicleFound} />
            )}
          </div>

          {/* RIGHT: contacts card */}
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

      <section className="max-w-7xl mx-auto px-4 pb-12">
        <h2 className="text-2xl md:text-3xl font-semibold">
          Toutes nos pièces auto, pièces détachées
        </h2>
        <p className="text-orange-600 font-semibold mt-1">
          Pièces détachées automobile par famille de produit
        </p>

        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {cats.map((cat, index) => (
            <article key={cat.slug} className="border rounded-2xl p-4">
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
                <a href={`/category/${cat.slug}`}>{cat.title}</a>
              </h3>
              <ul className="mt-3 space-y-2 text-sm">
                {cat.items.map((it, i) => (
                  <li
                    key={i}
                    className="flex items-start justify-between gap-2"
                  >
                    <a
                      href={`/category/${cat.slug}?sub=${it.slug}`}
                      className="hover:underline"
                    >
                      {it.name}
                    </a>
                  </li>
                ))}
              </ul>
            </article>
          ))}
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

