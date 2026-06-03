import BreadCrumbs from "@/components/common/BreadCrumbs";
import { prisma } from "@/lib/prisma";
import Image from "next/image";
import Link from "next/link";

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

  const plate = (
    Array.isArray(searchParams.plate)
      ? searchParams.plate[0]
      : (searchParams.plate ?? "")
  ).trim();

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
      products = await prisma.product.findMany({
        where,
        include: { images: true, category: true },
        take: 50,
        orderBy: { title: "asc" },
      });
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
          <h2 className="text-xl font-semibold">Produits trouvés</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <article
                key={p.id}
                className="border rounded-2xl p-4 flex flex-col gap-3"
              >
                <div className="aspect-4/3 rounded bg-gray-100 overflow-hidden flex items-center justify-center">
                  {p.images.length > 0 ? (
                    <Image
                      src={p.images[0].url}
                      alt={p.title || "Товар"}
                      width={400}
                      height={300}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-gray-400 text-sm">
                      Photo indisponible
                    </span>
                  )}
                </div>
                <div className="text-sm text-gray-600 flex flex-wrap gap-3">
                  {p.sku && (
                    <span>
                      SKU: <b>{p.sku}</b>
                    </span>
                  )}
                  {p?.category?.name && (
                    <span>
                      Catégorie: <b>{p.category.name}</b>
                    </span>
                  )}
                </div>
                <Link href={`/product/${p.slug}`}>
                  <h3 className="mt-1 text-lg font-semibold">{p.title}</h3>
                </Link>
              </article>
            ))}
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
