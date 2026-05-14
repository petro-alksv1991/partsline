// app/search/page.tsx
import BreadCrumbs from "@/components/common/BreadCrumbs";
import { prisma } from "@/lib/prisma";
import Link from "next/link";

export const dynamic = "force-dynamic";

const MIN_CODE_LEN = 3; // мінімальна довжина коду після двокрапки, щоб уникати хибних збігів (напр. "B")

// ---------- helpers ----------
function getFirstString(obj: any, keys: string[]) {
  for (const k of keys) {
    const v = obj?.[k];
    if (typeof v === "string") return v;
    if (Array.isArray(v) && v.length) return v[0] as string;
  }
  return "";
}

function normalizeVin(vin: string) {
  return (vin || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/[IOQ]/g, "");
}

function normalizePartCode(raw: string) {
  // Беремо все після останньої двокрапки (бренд відкидаємо)
  const s = (raw || "").toUpperCase().trim();
  const afterColon = s.includes(":") ? s.split(":").pop()! : s;
  // Прибираємо пробіли та роздільники, залишаємо лише A-Z/0-9
  return afterColon.replace(/\s/g, "").replace(/[^A-Z0-9]/g, "");
}

// Витягуємо всі коди ПІСЛЯ двокрапки з рядка: "BRAND: CODE ..."
function extractCodesPairs(raw: string): { raw: string; norm: string }[] {
  if (!raw) return [];
  const src = raw.toUpperCase();
  // захоплюємо все, що праворуч від ":" до першого розділювача/пробілу; дозволяємо ._- усередині
  const re = /:\s*([A-Z0-9][A-Z0-9._-]*)/g;
  const out: { raw: string; norm: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const rawCode = m[1].trim();
    // код має містити принаймні одну цифру та бути достатньої довжини
    if (!/\d/.test(rawCode)) continue;
    const norm = rawCode.replace(/[^A-Z0-9]/g, "");
    if (norm.length < MIN_CODE_LEN) continue;
    out.push({ raw: rawCode, norm });
  }
  // де-дублюємо по нормалізованому значенню
  const seen = new Set<string>();
  return out.filter(({ norm }) =>
    seen.has(norm) ? false : (seen.add(norm), true)
  );
}

function extractQuery(raw: string) {
  if (!raw) return "";
  const q = raw.trim();
  try {
    if (/^https?:\/\//i.test(q)) {
      const u = new URL(q);
      let slug = u.pathname.split("/").filter(Boolean).pop() || "";
      slug = slug.replace(/\.[a-z0-9]+$/i, "");
      return slug || q;
    }
  } catch {}
  return q;
}

// ---------- types ----------
type SearchParams = { [key: string]: string | string[] | undefined };

// ---------- page ----------
export default async function SearchPage(
  props: {
    searchParams: Promise<SearchParams>;
  }
) {
  const searchParams = await props.searchParams;
  // можливі параметри: ?q=, ?query=, ?vin=, ?code=, ?plate=
  const vinParam = getFirstString(searchParams, ["vin"]);
  const codeParam = getFirstString(searchParams, ["plate", "code"]);
  const rawQ = getFirstString(searchParams, [
    "q",
    "query",
    "s",
    "search",
    "term",
    "text",
  ]);
  const qExtracted = extractQuery(rawQ);
  const q = (qExtracted || "").trim();
  // codeRaw — те, що після двокрапки, без зайвих пробілів; codeNorm — нормалізований (без роздільників)
  const codeRaw = (() => {
    const s = (codeParam || "").trim();
    if (!s) return "";
    const afterColon = s.includes(":") ? s.split(":").pop()!.trim() : s;
    return afterColon.replace(/\s/g, "");
  })();
  const codeNorm = normalizePartCode(codeParam);
  const qNorm = normalizePartCode(q);
  const vin = normalizeVin(vinParam);

  const isVin = vin.length === 17;
  const isCode = codeNorm.length > 0;
  const isText = q.length > 0;

  // "жорсткий" режим: якщо у запиті присутні двокрапки, шукаємо ТІЛЬКИ значення після двокрапки
  const colonPairsQ = extractCodesPairs(q);
  const colonPairsCode =
    codeParam && codeParam.includes(":") ? extractCodesPairs(codeParam) : [];
  const colonPairs = [...colonPairsQ, ...colonPairsCode];
  const colonRawList = Array.from(new Set(colonPairs.map((p) => p.raw)));
  const colonNormList = Array.from(new Set(colonPairs.map((p) => p.norm)));

  // Нормалізований рядок пошуку для crossCode: без пробілів і не-альфанумеричних символів
  // Використовується для порівняння з боку БД (де в коді можуть бути пробіли)
  const crossSearchNorm =
    (isCode ? codeNorm : qNorm).length >= MIN_CODE_LEN
      ? isCode
        ? codeNorm
        : qNorm
      : "";

  let products: any[] = [];
  let errorMsg = "";

  try {
    let where: any = undefined;

    if (isVin) {
      // VIN-пошук
      where = {
        OR: [
          { sku: { contains: vin, mode: "insensitive" } },
          {
            attributes: {
              some: { value: { contains: vin, mode: "insensitive" } },
            },
          },
        ],
      };
    } else if (colonPairs.length > 0) {
      // ЖОРСТКИЙ РЕЖИМ "після двокрапки": шукаємо ТІЛЬКИ коди після ":".
      // Ігноруємо будь-які текстові збіги та бренди, не беремо сирі "contains".
      const ors: any[] = [];
      // Додатково пробуємо точні збіги у SKU/CODE (без "contains"), якщо вони є у сирому вигляді:
      if (colonRawList.length) {
        ors.push(
          ...colonRawList.map((r) => ({
            sku: { equals: r, mode: "insensitive" },
          })),
          ...colonRawList.map((r) => ({
            code: { equals: r, mode: "insensitive" },
          }))
        );
      }
      where = ors.length ? { OR: ors } : undefined;
    } else {
      // Звичайний режим: текст + простий код/крос-код без двокрапки
      const ors: any[] = [];
      if (isText) {
        ors.push(
          { title: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
          { slug: { contains: q.toLowerCase(), mode: "insensitive" } },
          { sku: { contains: qNorm, mode: "insensitive" } },
          { code: { contains: q, mode: "insensitive" } },
          { crossCode: { contains: q, mode: "insensitive" } },
          // якщо у запиті були пробіли — також шукаємо нормалізований варіант
          { crossCode: { contains: qNorm, mode: "insensitive" } }
        );
      }
      if (isCode) {
        ors.push(
          { sku: { contains: codeRaw, mode: "insensitive" } },
          { code: { contains: codeRaw, mode: "insensitive" } },
          { crossCode: { contains: codeRaw, mode: "insensitive" } },
          // пошук у crossCode за нормалізованим кодом (пробіли з боку користувача)
          { crossCode: { contains: codeNorm, mode: "insensitive" } }
        );
      }
      if (ors.length) where = { OR: ors };
    }
    if (crossSearchNorm && !isVin && colonPairs.length === 0) {
      const needle = `%${crossSearchNorm}%`;
      const rows = await prisma.$queryRaw<{ id: number }[]>`
        SELECT id FROM "Product"
        WHERE REGEXP_REPLACE(UPPER("crossCode"), '[^A-Z0-9]', '', 'g') LIKE ${needle}
      `;
      if (rows.length > 0) {
        const ids = rows.map((r) => r.id);
        const idCondition = { id: { in: ids } };
        where = where
          ? { OR: [where, idCondition] }
          : idCondition;
      }
    }

    if (where) {
      products = await prisma.product.findMany({
        where,
        include: {
          images: true,
          category: true,
        },
        take: 50,
        orderBy: { title: "asc" },
      });
    }
  } catch (e: any) {
    errorMsg = e?.message || "Erreur de recherche.";
  } finally {
    await prisma.$disconnect();
  }

  return (
    <>
      <main className="max-w-7xl mx-auto px-4 py-8">
        <BreadCrumbs>
          <>
            / <span>Recherche</span>
          </>
        </BreadCrumbs>
        <h1 className="mt-3 text-3xl font-semibold">Recherche</h1>
        {!isVin && !isText && !isCode && (
          <p className="mt-3 text-gray-600">
            Saisissez le VIN (17 caractères), le code/cross-code ou le nom du
            produit, puis appuyez sur « Recherche.
          </p>
        )}
        {vinParam && !isVin && (
          <p className="mt-3 text-red-600">
            Le VIN doit contenir exactement 17 caractères (sans I, O, Q).
          </p>
        )}
        {errorMsg && <p className="mt-3 text-red-600">{errorMsg}</p>}

        {products.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xl font-semibold">Produits trouvés</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((p: any) => (
                <article
                  key={p.id}
                  className="border rounded-2xl p-4 flex flex-col gap-3"
                >
                  <div className="aspect-[4/3] rounded bg-gray-100 overflow-hidden flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.images.length > 0 ? (
                      <img
                        src={p.images[0].url}
                        alt={p.title || "Товар"}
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

        {products.length === 0 && (isVin || isText || isCode) && (
          <p className="mt-6 text-gray-600">
            Aucun résultat trouvé. Essayez une autre requête.
          </p>
        )}
      </main>
    </>
  );
}
