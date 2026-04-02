"use client";
import Link from "next/link";
import { useEffect, useState, Suspense, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Loading from "./loading";
import { BRANDS } from "@/components/Brands";
import { applyGoogleTranslateFix } from "@/utils/apply-google-translate";

applyGoogleTranslateFix();

type UICategory = {
  title: string;
  slug: string;
  image?: string | null;
  items: UICategory[];
  icon?: ReactNode;
  name?: string;
};

type ContactInfo = {
  title: string;
  subtitle?: string | null;
  phone?: string | null;
  email?: string | null;
};

export default function Home() {
  return (
    <Suspense fallback={<Loading />}>
      <HomeInner />
    </Suspense>
  );
}

function HomeInner() {
  const [tab, setTab] = useState<"PLATE" | "VEH" | "VIN" | "REF">("PLATE");
  const [cats, setCats] = useState<UICategory[]>([]);
  const fallbackCategories: UICategory[] = [];
  const [contact, setContact] = useState<ContactInfo | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/categories/home", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const mapped: UICategory[] = (Array.isArray(data) ? data : []).map(
          (c: any) => ({
            title: c.name,
            slug: c.slug,
            image: c.image ?? null,
            items: Array.isArray(c.children) ? c.children : [],
          }),
        );
        setCats(mapped);
      } catch {
        // ignore, fallback will be used
      }
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/contact", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        setContact({
          title: data?.title ?? "",
          subtitle: data?.subtitle ?? "",
          phone: data?.phone ?? "",
          email: data?.email ?? "",
        });
      } catch {
        // silent fallback to hardcoded values below
      }
    })();
  }, []);

  const categoriesData = cats.length ? cats : fallbackCategories;

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 rounded-lg bg-black text-white px-4 py-2 shadow">
          {toast}
        </div>
      )}
      <section className="max-w-7xl mx-auto px-4 py-8">
        <h1 className="text-2xl md:text-3xl font-semibold">
          Trouvez vos pièces — mise à jour
        </h1>
        <p className="text-gray-600 mt-1">
          EUR • Recherche par immatriculation, VIN, véhicule ou référence
        </p>
        <div className="mt-5 grid gap-6 md:grid-cols-3">
          {/* LEFT: search card */}
          <div className="border rounded-2xl p-4 md:col-span-2">
            <div className="flex flex-wrap gap-2">
              {[
                ["PLATE", "Par immatriculation"],
                ["VEH", "Par véhicule"],
                ["VIN", "Par VIN"],
                ["REF", "Par référence/nom"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTab(key as any)}
                  className={`px-3 py-2 rounded-xl text-sm border ${tab === key ? "bg-black text-white" : "bg-white"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-4">
              {tab === "PLATE" && <PlateSearch />}
              {tab === "VEH" && <VehicleSearch />}
              {tab === "VIN" && <VinSearch />}
              {tab === "REF" && <RefSearch />}
            </div>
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
          {categoriesData.map((cat, index) => (
            <article key={cat.slug} className="border rounded-2xl p-4">
              <div className="mb-3 relative h-32 overflow-hidden rounded-lg bg-gray-100">
                {/* prefer real image; fallback to icon */}
                {cat.image ? (
                  <img
                    src={cat.image}
                    alt={cat.title}
                    className="w-full h-full absolute  object-cover"
                    sizes="(min-width: 1024px) 25vw, 50vw"
                    fetchPriority={index === 0 ? "high" : "auto"}
                    loading={index === 0 ? "eager" : "lazy"}
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center bg-gray-50">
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
              <img
                src={b.src}
                alt={b.name}
                width={254}
                height={186}
                className="h-10 md:h-12 lg:h-14 w-auto object-contain"
                loading={i === 0 ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : "auto"}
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

function PlateSearch() {
  async function onSubmit(e: any) {
    e.preventDefault();
    /*const form = new FormData(e.currentTarget);
    const res = await fetch("/api/search/plate", {
      method: "POST",
      body: form,
    });
    const data = await res.json();
    alert(JSON.stringify(data, null, 2));*/
  }
  return (
    <form className="grid grid-cols-1 md:grid-cols-4 gap-3" onSubmit={onSubmit}>
      <select
        name="country"
        className="border rounded-xl px-3 py-2"
        defaultValue="FR"
      >
        {["FR", "PL", "UA", "DE", "ES", "IT"].map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <input
        name="plate"
        className="border rounded-xl px-3 py-2 md:col-span-2"
        placeholder="AA-123-AA"
        required
      />
      <button className="rounded-xl px-4 py-2 bg-black text-white">
        Rechercher
      </button>
    </form>
  );
}

function VehicleSearch() {
  return (
    <form
      className="grid grid-cols-1 md:grid-cols-5 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
      }}
    >
      <select className="border rounded-xl px-3 py-2">
        <option>Marque</option>
      </select>
      <select className="border rounded-xl px-3 py-2">
        <option>Modèle</option>
      </select>
      <select className="border rounded-xl px-3 py-2">
        <option>Moteur</option>
      </select>
      <input
        className="border rounded-xl px-3 py-2"
        placeholder="Année de fabrication (optionnel)"
      />
      <button className="rounded-xl px-4 py-2 bg-black text-white">
        Rechercher
      </button>
    </form>
  );
}

function VinSearch() {
  return (
    <div className="w-full md:max-w-xl md:mx-auto">
      <form
        className="flex gap-3 flex-col md:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
        }}
      >
        <input
          className="border rounded-xl px-3 py-2 w-full"
          placeholder="Напр., WDB12345678901234"
        />
        <button className="rounded-xl px-4 py-2 bg-black text-white">
          Reconnaître
        </button>
      </form>
    </div>
  );
}

function RefSearch() {
  const router = useRouter();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const raw = String(form.get("q") ?? form.get("plate") ?? "").trim();
    if (!raw) return;
    const q = raw.replace(/\s+/g, " ");
    router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  return (
    <form className="flex gap-3 flex-col md:flex-row" onSubmit={onSubmit}>
      <input
        className="border rounded-xl px-3 py-2 w-full"
        name="q"
        placeholder="Numéro ou nom de l'article"
        aria-label="Recherche par numéro ou nom d'article"
      />
      <button
        type="submit"
        className="rounded-xl px-4 py-2 bg-black text-white"
      >
        Recherche
      </button>
    </form>
  );
}
