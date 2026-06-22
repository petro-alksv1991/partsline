import BreadCrumbs from "@/components/common/BreadCrumbs";
import { prisma } from "@/lib/prisma";
import { loadBrandSet, parseQuery } from "@/lib/search-parser";
import { fuzzyTokens, fuzzyTitleSearch, FUZZY_RESULT_THRESHOLD } from "@/lib/fuzzy-search";
import { loadCategoryLexicon, matchCategory, normalizeWords } from "@/lib/category-match";
import Image from "next/image";
import Link from "next/link";
import AddToCartWithQty from "@/components/cart/AddToCartWithQty";
import { PriceUtils } from "@/utils/common/price.utils";
import { getUserRoleFromSession } from "@/actions/user.action";
import { getDiscountPercent } from "@/actions/discount.action";
import InStock from "@/components/category/InStock";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

export const dynamic = "force-dynamic";

const SEARCH_PAGE_SIZE = 20;

const SEARCH_SELECT = {
  id: true, slug: true, title: true, description: true,
  sku: true, code: true, crossCode: true, price: true,
  quantityStore: true, quantityStock: true,
  images:   { select: { url: true }, take: 1, orderBy: { position: "asc" as const } },
  category: { select: { name: true } },
} as const;

type SearchProduct = {
  id: number; slug: string; title: string; description: string | null;
  sku: string | null; code: string | null; crossCode: string | null; price: unknown;
  quantityStore: number; quantityStock: number;
  images: { url: string }[];
  category: { name: string } | null;
  _semantic?: boolean; // résultat du complément catégorie-sémantique (trié après exacts, avant flou)
  _fuzzy?: boolean;    // résultat du fallback flou (toujours trié en dernier)
};

// Détecte si la query ressemble à une référence pièce/OEM saisie avec espaces :
// "651 090 31 52", "A 651 090 31 52", "8FK 351 007 081" → true
// "13.0460-4877.2", "6510903152", "plaquette frein" → false
//
// On ne normalise QUE les queries avec espaces : c'est la présence d'espaces
// qui déclenche le mode multi-mots (AND par token) et produit des résultats
// bruités. Les refs avec tirets/points sans espaces ("13.0460-4877.2") sont
// déjà correctement recherchées en un seul terme — les normaliser casserait
// les matches crossCode qui stockent ces refs avec leurs séparateurs.
function isOemQuery(q: string): boolean {
  if (!/\s/.test(q)) return false;                  // doit contenir au moins un espace
  const stripped = q.replace(/[\s\-\.]/g, "");
  return stripped.length >= 5 && /\d/.test(stripped);
}

// Нормалізація OEM-рядка запиту: прибирає роздільники (пробіли/дефіси/крапки) + uppercase.
// "651 090 31 52" → "6510903152", "A 651 090 31 52" → "A6510903152".
// Роль відмінна від normalize (oem-match) — тут нормалізуємо ввід користувача для ILIKE,
// а не склад crossCode для OEM-set.
function normalizeOemQuery(q: string): string {
  return q.replace(/[\s\-\.]/g, "").toUpperCase();
}

// Échelle de scores :
//   6   = correspondance exacte (code/sku/titre === query)
//   4   = titre/code/sku commence par la query
//   1   = contient la query
//   +2  = un token de q est un mot ALL-CAPS dans le titre (produit DE la marque)
//   →2  = la marque est préfixe dans crossCode (compatible, pas la marque elle-même)
// Garanti : produit DE la marque (score≥3) > compatible crossCode (score=2) > sans lien (score=1)
function scoreProduct(p: SearchProduct, q: string): number {
  const qLow   = q.toLowerCase();
  const tokens = qLow.split(/\s+/).filter(t => t.length > 1);
  const t      = (p.title ?? "").toLowerCase();
  const c      = (p.code  ?? "").toLowerCase();
  const s      = (p.sku   ?? "").toLowerCase();

  let score: number;
  if (t === qLow || c === qLow || s === qLow)
    score = 6;
  else if (t.startsWith(qLow) || c.startsWith(qLow) || s.startsWith(qLow))
    score = 4;
  else
    score = 1;

  // +2 si un token de q est un mot ALL-CAPS dans le titre (produit DE la marque)
  // Pour une query marque seule ("FEBI") : score = 1+2 = 3 pour les produits FEBI,
  // vs 2 pour les compatibles, vs 1 pour les autres — tri correct garanti.
  const titleWords = (p.title ?? "").split(/\s+/);
  if (tokens.some(tok => titleWords.some(w => w === tok.toUpperCase()))) score += 2;

  // →2 si la marque est préfixe dans crossCode (compatible, priorité moindre que produit DE la marque)
  if (score < 3 && p.crossCode) {
    const isBrandInCrossCode = tokens.some(tok =>
      p.crossCode!
        .split(/[,\r\n]+/)
        .some(part => part.split(":")[0].trim().toLowerCase() === tok)
    );
    if (isBrandInCrossCode) score = 2;
  }

  return score;
}

function getPageNumbers(totalPages: number, page: number): (number | "ellipsis")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages: (number | "ellipsis")[] = [1];
  if (page > 3) pages.push("ellipsis");
  for (let p = Math.max(2, page - 1); p <= Math.min(totalPages - 1, page + 1); p++) pages.push(p);
  if (page < totalPages - 2) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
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

  const currentPage = Math.max(
    1,
    parseInt(typeof searchParams.page === "string" ? searchParams.page : "1", 10) || 1,
  );

  const hasQuery = q.length >= 3;

  let products: SearchProduct[] = [];
  let totalCount = 0;
  let totalPages = 1;
  let errorMsg = "";

  const [userRole, discountPercent] = await Promise.all([
    getUserRoleFromSession(),
    getDiscountPercent(),
  ]);

  try {
    if (hasQuery) {
      // ── Phase 5 : parser de requête combinée ──────────────────────────────
      // Détecte brand / oemRef / keywords dans la query libre.
      // Ex : "bosch filtre à air" → {brand:"BOSCH", keywords:["filtre","air"]}
      //      "NRF A0032309011"    → {brand:"NRF", oemRef:"A0032309011"}
      // La liste de marques est chargée une fois au démarrage (cache mémoire).
      const brandSet = await loadBrandSet();
      const parsed   = parseQuery(q, brandSet);

      let rows: SearchProduct[];

      if (parsed.brand && (parsed.keywords.length > 0 || parsed.oemRef !== null)) {
        // ── Chemin combiné : brand + (keywords | oemRef) ──────────────────
        // La marque doit apparaître dans le titre (produits DE la marque).
        // Keywords et/ou oemRef affinent dans les champs appropriés.
        const brandCond = { title: { contains: parsed.brand, mode: "insensitive" as const } };

        if (parsed.oemRef) {
          rows = await prisma.product.findMany({
            where: {
              isActive: true,
              AND: [
                brandCond,
                {
                  OR: [
                    { title:     { contains: parsed.oemRef, mode: "insensitive" as const } },
                    { code:      { contains: parsed.oemRef, mode: "insensitive" as const } },
                    { sku:       { contains: parsed.oemRef, mode: "insensitive" as const } },
                    { crossCode: { contains: parsed.oemRef, mode: "insensitive" as const } },
                  ],
                },
              ],
            },
            select: SEARCH_SELECT,
          }) as SearchProduct[];
        } else {
          rows = await prisma.product.findMany({
            where: {
              isActive: true,
              AND: [
                brandCond,
                ...parsed.keywords.map(kw => ({
                  title: { contains: kw, mode: "insensitive" as const },
                })),
              ],
            },
            select: SEARCH_SELECT,
          }) as SearchProduct[];
        }
      } else {
        // ── Chemin existant : OEM, multi-mots, ou terme seul ─────────────
        // Inchangé — les 4 cas de régression (A1-A4) passent ici.
        const oemLike   = isOemQuery(q);
        const searchQ   = oemLike ? normalizeOemQuery(q) : q;
        const tokens    = q.trim().split(/\s+/).filter(t => t.length > 1);
        const multiWord = !oemLike && tokens.length > 1;

        rows = multiWord
          ? await prisma.product.findMany({
              where: {
                isActive: true,
                AND: tokens.map(token => ({
                  OR: [
                    { title:       { contains: token, mode: "insensitive" as const } },
                    { code:        { contains: token, mode: "insensitive" as const } },
                    { crossCode:   { contains: token, mode: "insensitive" as const } },
                    { description: { contains: token, mode: "insensitive" as const } },
                  ],
                })),
              },
              select: SEARCH_SELECT,
            }) as SearchProduct[]
          : await prisma.product.findMany({
              where: {
                isActive: true,
                OR: [
                  { title:       { contains: searchQ, mode: "insensitive" as const } },
                  { code:        { contains: searchQ, mode: "insensitive" as const } },
                  { sku:         { contains: searchQ, mode: "insensitive" as const } },
                  { crossCode:   { contains: searchQ, mode: "insensitive" as const } },
                  { description: { contains: searchQ, mode: "insensitive" as const } },
                ],
              },
              select: SEARCH_SELECT,
            }) as SearchProduct[];
      }

      // ── Complément catégorie-sémantique : keyword = nom de catégorie ─────────
      // Ex : "bosch freinage" → titres « Disque de frein BOSCH » (mot "freinage"
      // absent du titre). Priorité ABSOLUE au littéral : ne s'active que si
      //   (a) l'exact a renvoyé < seuil, OU
      //   (b) AUCUN résultat littéral ne contient le mot-catégorie dans son titre
      // → le complément n'apporte que des produits que le littéral ne couvre pas.
      {
        const lexicon  = await loadCategoryLexicon();
        const catMatch = matchCategory(parsed.keywords, lexicon);
        if (catMatch) {
          const literalCoversCategory = rows.some(r => {
            const tw = new Set(normalizeWords(r.title ?? ""));
            return catMatch.matchedWords.every(w => tw.has(w));
          });
          if (rows.length < FUZZY_RESULT_THRESHOLD || !literalCoversCategory) {
            // AND logique : catégorie ET (marque si détectée) ET (réf si détectée)
            const and: object[] = [{ categoryId: { in: catMatch.categoryIds } }];
            if (parsed.brand) and.push({ title: { contains: parsed.brand, mode: "insensitive" as const } });
            if (parsed.oemRef) and.push({
              OR: [
                { code:      { contains: parsed.oemRef, mode: "insensitive" as const } },
                { sku:       { contains: parsed.oemRef, mode: "insensitive" as const } },
                { crossCode: { contains: parsed.oemRef, mode: "insensitive" as const } },
              ],
            });
            const semRows = await prisma.product.findMany({
              where:  { isActive: true, AND: and },
              select: SEARCH_SELECT,
            }) as SearchProduct[];
            const existing = new Set(rows.map(r => r.id));
            const fresh = semRows.filter(r => !existing.has(r.id));
            for (const sr of fresh) sr._semantic = true;
            rows = [...rows, ...fresh];
          }
        }
      }

      // ── Fallback flou (pg_trgm) : UNIQUEMENT si l'exact est pauvre ───────────
      // Ne s'active que si la recherche exacte ci-dessus a renvoyé < seuil résultats
      // ET que la query a des tokens texte ≥4 lettres (pas une réf OEM). Les résultats
      // flous sont AJOUTÉS (jamais en remplacement) et toujours triés après les exacts.
      if (rows.length < FUZZY_RESULT_THRESHOLD) {
        const tokens = fuzzyTokens(q);
        if (tokens.length > 0) {
          const fuzzyIds = await fuzzyTitleSearch(tokens);
          const existing = new Set(rows.map(r => r.id));
          const newIds   = fuzzyIds.filter(id => !existing.has(id));
          if (newIds.length > 0) {
            const fuzzyRows = await prisma.product.findMany({
              where:  { id: { in: newIds }, isActive: true },
              select: SEARCH_SELECT,
            }) as SearchProduct[];
            // Préserve l'ordre de pertinence flou renvoyé par fuzzyTitleSearch
            const order = new Map(newIds.map((id, i) => [id, i]));
            fuzzyRows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
            for (const fr of fuzzyRows) fr._fuzzy = true;
            rows = [...rows, ...fuzzyRows];
          }
        }
      }

      // Tri en 3 niveaux : littéral (0) < catégorie-sémantique (1) < flou (2).
      // Le littéral garde son scoring 1→6 ; les compléments suivent, jamais devant.
      const tier = (p: SearchProduct) => (p._fuzzy ? 2 : p._semantic ? 1 : 0);
      rows.sort((a, b) => {
        const ta = tier(a), tb = tier(b);
        if (ta !== tb) return ta - tb;
        if (ta === 0) {                            // littéraux : score décroissant
          const diff = scoreProduct(b, q) - scoreProduct(a, q);
          return diff !== 0 ? diff : (a.title ?? "").localeCompare(b.title ?? "");
        }
        return (a.title ?? "").localeCompare(b.title ?? ""); // compléments : alpha stable
      });

      totalCount = rows.length;
      totalPages = Math.max(1, Math.ceil(totalCount / SEARCH_PAGE_SIZE));
      products   = rows.slice((currentPage - 1) * SEARCH_PAGE_SIZE, currentPage * SEARCH_PAGE_SIZE);
    }
  } catch (e: unknown) {
    errorMsg = e instanceof Error ? e.message : "Erreur de recherche.";
  }

  function buildHref(page: number) {
    const sp = new URLSearchParams();
    if (q) sp.set("plate", q);
    if (page > 1) sp.set("page", String(page));
    const qs = sp.toString();
    return `/search${qs ? `?${qs}` : ""}`;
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
          <p className="text-sm text-gray-600">
            <span className="font-semibold">{totalCount}</span> article{totalCount > 1 ? "s" : ""} trouvé{totalCount > 1 ? "s" : ""}
          </p>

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

                {getPageNumbers(totalPages, currentPage).map((pg, i) =>
                  pg === "ellipsis" ? (
                    <PaginationItem key={`ellipsis-${i}`}>
                      <PaginationEllipsis />
                    </PaginationItem>
                  ) : (
                    <PaginationItem key={pg}>
                      <PaginationLink href={buildHref(pg)} isActive={pg === currentPage}>
                        {pg}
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
