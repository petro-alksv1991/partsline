/**
 * MATCHING_V4 — рушій pair-based (ідентичність TecDoc `legacyArticleId`).
 *
 * Принцип (дизайн docs/I4_DESIGN_PAIR_BASED.md, gate Stage 1): кожен SKU стоку має pair-based
 * ідентичність = його `legacyArticleId`, розв'язані OFFLINE (scripts/v4_build_index.py, own-ref +
 * близнюки відомих марок) і зафіксовані в lib/matching/sku-legacy-index.json. У runtime комбінований
 * виклик getArticles(legacyArticleIds, linkageTargetId=kType, P∪M) повертає ID, ЗВ'ЯЗАНІ з авто; SKU
 * сумісний тоді, коли хоч один його legacyArticleId зв'язаний. Марку несе сам ID → кінець FP через
 * спільний номер.
 *
 * Шляхи (тегуються для трасування — жодного тихого fallback, див. gap I8):
 *   v4_pair            — SKU з pair-based ідентичністю → рішення через перетин (авторитетне).
 *   v3_fallback        — механічний SKU БЕЗ розв'язаної ідентичності → шлях V3 без змін.
 *   excluded_chemistry — категорія-консуматив/хімія (без fitment TecDoc) → шлях V3 без змін.
 *
 * Індекс перебудовується щомісяця (refresh TecDoc): resolutionVersion змінюється → кеш інвалідується,
 * а популяція v3_fallback спадає. Overrides (denylist/allowlist) лишаються ОСТАННІМ фільтром роуту
 * (route.ts:179-181), без змін.
 */
import rawIndex from './sku-legacy-index.json';
import { normalizeRef } from './normalizeRef';
import { fetchLinkedLegacyIds, getEngineIds, getTecdocVersion, TecdocPartialError, type StockLike } from './engine';
import { prisma } from '../prisma';

interface RuntimeIndex {
  meta: { resolutionVersion: string; built: string; covered: number; noIdentityMechanical: number };
  chemicalCats: string[];
  skus: Record<string, number[]>;
  skusTolerant?: Record<string, number[]>;   // канал own_ref_tolerant (ОКРЕМИЙ, вимикається окремо)
  skusOwn?: Record<string, number[]>;         // legacyId d'identité PROPRE (marque en TecDoc) — pour le gate OE
  noIdentity: Record<string, { cat: string; cause: string; shafer: boolean }>;
}
const IDX = rawIndex as RuntimeIndex;
const CHEM = new Set(IDX.chemicalCats);
const TOL = IDX.skusTolerant ?? {};
const OWN = IDX.skusOwn ?? {};

export const V4_RESOLUTION_VERSION = IDX.meta.resolutionVersion;
export type V4Path = 'v4_pair' | 'v3_fallback' | 'excluded_chemistry';
export type V4Channel = 'primary' | 'own_ref_tolerant' | null;

/** Категорія-консуматив/хімія (жодного fitment авто в TecDoc) → поза периметром V4. */
export function isChemicalCategory(slug: string): boolean { return CHEM.has(slug); }

/** Pair-based ідентичність продукту: { primary (own branded + близнюки PRIMARY), tolerant (own_ref_tolerant) }. */
export function productIdentity(p: StockLike): { primary: number[]; tolerant: number[] } {
  const keys = [normalizeRef(p.sku), normalizeRef(p.code)].filter(Boolean) as string[];
  const primary = new Set<number>(); const tolerant = new Set<number>();
  for (const k of keys) {
    for (const id of IDX.skus[k] ?? []) primary.add(id);
    for (const id of TOL[k] ?? []) tolerant.add(id);
  }
  return { primary: [...primary], tolerant: [...tolerant] };
}

/** legacyId d'identité PROPRE (marque du produit en TecDoc) — vide pour les pièces sans marque TecDoc
 *  (Shafer/aftermarket). Utilisé par le gate OE pour distinguer « lié en direct » de « lié via jumeau ». */
export function productOwnIdentity(p: StockLike): number[] {
  const own = new Set<number>();
  for (const k of [normalizeRef(p.sku), normalizeRef(p.code)].filter(Boolean) as string[])
    for (const id of OWN[k] ?? []) own.add(id);
  return [...own];
}

/** legacyId JUMEAU (analogues cross-réf : MANN/Bosch/Knecht…) = identité primaire \ identité propre.
 *  Vide si le SKU n'a que son propre article. Utilisé par le diagnostic parity (proofClass PROXY_JUMEAU). */
export function productJumeauIdentity(p: StockLike): number[] {
  const own = new Set(productOwnIdentity(p));
  return productIdentity(p).primary.filter(id => !own.has(id));
}

/** Univers complet des candidats legacyId de l'index (skus ∪ tolerant) — pour le build channel-split diagnostic
 *  (getLinkedByChannelForKType dans explain.ts). Même univers que le cache prod (ALL_CANDIDATES). */
export function allV4Candidates(): number[] { return ALL_CANDIDATES; }

/** Шлях V4 продукту ПЕРЕД будь-яким мережевим викликом (для розбиття + тегування). */
export function v4PathOf(p: StockLike, slug: string): { path: V4Path; primary: number[]; tolerant: number[] } {
  if (isChemicalCategory(slug)) return { path: 'excluded_chemistry', primary: [], tolerant: [] };
  const { primary, tolerant } = productIdentity(p);
  if (primary.length || tolerant.length) return { path: 'v4_pair', primary, tolerant };
  return { path: 'v3_fallback', primary: [], tolerant: [] };
}

// ── Кеш у пам'яті ЗВ'ЯЗАНОГО set за kType (ключ s4-{tecdocVersion}-{resolutionVersion}) ─────────
// Зв'язок legacyArticleId з kType є внутрішнім → накопичуємо за kType уже опитані ID (queried)
// та зв'язану підмножину (linked). Інвалідація зміною версії (refresh TecDoc АБО перебудова
// індексу). Персистенція в DB = питання деплою (Stage 3+), тут — пам'ять.
// ── Cache du set lié V4 (mémoire + DB PERSISTANT) ───────────────────────────────────────────────
// `full` = les legacyArticleId de NOTRE univers d'index liés au kType (P∪M). Construit UNE fois sur
// l'univers COMPLET des candidats (donc candidat-INDÉPENDANT → stable) puis persisté en DB
// (TecdocLinkedSetCache) → survit aux redémarrages / instances / auto-scaling DigitalOcean. C'est ce qui
// tue le « cold 12-15 s » qui se répétait à chaque cycle de conteneur (avant : cache mémoire seul).
// MÉCANISME INCHANGÉ (jointure-inverse) : le statut « lié » d'un candidat ne dépend pas des autres du
// batch (perPage 1000 ≥ chunk 1000, aucune troncature) → `full ∩ candidats` == jointure-inverse(candidats)
// à l'IDENTIQUE. 0 FP / 0 FN (≠ forward-full, écarté car FN massifs, cf. validation 2026-07-XX).
interface KtEntry { version: string; full: Set<number> }
const memLinked = new Map<number, KtEntry>();
const inflight = new Map<number, Promise<Set<number>>>();
async function v4Version(): Promise<string> { return `s4-${await getTecdocVersion()}-${V4_RESOLUTION_VERSION}`; }

// Univers de candidats = TOUS les legacyId de l'index (skus + tolerant), figé au chargement du module.
const ALL_CANDIDATES: number[] = (() => {
  const s = new Set<number>();
  for (const a of Object.values(IDX.skus)) for (const id of a) if (Number.isFinite(id)) s.add(id);
  for (const a of Object.values(TOL))      for (const id of a) if (Number.isFinite(id)) s.add(id);
  return [...s];
})();
const CAND_CHUNK = 1000, BUILD_POOL = 8;

// Construit le set complet (jointure-inverse sur TOUT l'univers), chunké + pool borné (doux pour TecAlliance).
// `complete=false` dès qu'un chunk a définitivement échoué (après réessais) → l'appelant sert la requête
// avec le partiel mais NE MET RIEN EN CACHE : un set tronqué persisté ferait disparaître des pièces
// pendant toute la durée de vie du cache, sans aucune trace.
async function buildFullLinked(kType: number, engineIds?: number[]): Promise<{ full: Set<number>; complete: boolean }> {
  const eids = engineIds ?? await getEngineIds(kType);
  const chunks: number[][] = [];
  for (let i = 0; i < ALL_CANDIDATES.length; i += CAND_CHUNK) chunks.push(ALL_CANDIDATES.slice(i, i + CAND_CHUNK));
  const full = new Set<number>();
  let complete = true;
  for (let i = 0; i < chunks.length; i += BUILD_POOL) {
    const res = await Promise.all(chunks.slice(i, i + BUILD_POOL).map(c =>
      fetchLinkedLegacyIds(kType, c, { engineIds: eids, strict: true })
        .then(s => ({ s, ok: true }))
        .catch((e: unknown) => ({ s: e instanceof TecdocPartialError ? e.partial : new Set<number>(), ok: false }))));
    for (const r of res) { if (!r.ok) complete = false; for (const id of r.s) full.add(id); }
  }
  return { full, complete };
}

// mémoire → DB → build (avec coalescing inflight pour éviter N builds parallèles au pre-warm).
async function getOrLoadFull(kType: number, engineIds?: number[]): Promise<Set<number>> {
  const version = await v4Version();
  const m = memLinked.get(kType);
  if (m && m.version === version) return m.full;
  const running = inflight.get(kType);
  if (running) return running;
  const cacheKey = `v4|${kType}|${version}`;
  const task = (async () => {
    try {
      const row = await prisma.tecdocLinkedSetCache.findUnique({ where: { cacheKey } });
      const arr = (row?.payload as unknown as { linked?: number[] } | null)?.linked;
      if (Array.isArray(arr)) { const full = new Set(arr); memLinked.set(kType, { version, full }); return full; }
    } catch { /* DB indisponible → build direct (dégrade en cache mémoire, comportement d'avant) */ }
    const { full, complete } = await buildFullLinked(kType, engineIds);
    if (!complete) {
      // Set INCOMPLET : on sert la requête en cours (mieux qu'une erreur), mais on ne mémorise RIEN —
      // ni en mémoire, ni en base. La requête suivante retentera. Sans ce garde-fou, un simple hoquet
      // TecAlliance gelait des faux négatifs invisibles pour ce véhicule jusqu'à expiration du cache.
      // eslint-disable-next-line no-console
      console.warn(`LINKED_SET_INCOMPLETE kType=${kType} liés=${full.size} — non mis en cache, nouvelle tentative au prochain appel`);
      return full;
    }
    memLinked.set(kType, { version, full });
    // persist non-bloquant (erreurs avalées → au pire on reste en cache mémoire)
    prisma.tecdocLinkedSetCache.upsert({
      where:  { cacheKey },
      update: { payload: { linked: [...full] }, createdAt: new Date() },
      create: { cacheKey, kType, nodeIds: 'v4', tecdocVersion: version, payload: { linked: [...full] } },
    }).catch(() => {});
    return full;
  })();
  inflight.set(kType, task);
  try { return await task; } finally { inflight.delete(kType); }
}

/**
 * Set legacyArticleId (parmi `candidates`) LIÉS au véhicule (P∪M). Lit le set complet persisté (0 appel
 * TecDoc si en cache DB/mémoire) et renvoie l'intersection. Résultat IDENTIQUE à l'ancienne jointure-inverse.
 */
export async function getLinkedLegacyIds(kType: number, candidates: number[], engineIds?: number[]): Promise<Set<number>> {
  const full = await getOrLoadFull(kType, engineIds);
  const out = new Set<number>();
  for (const id of new Set(candidates)) if (Number.isFinite(id) && full.has(id)) out.add(id);
  return out;
}

export function clearV4Cache(): void { memLinked.clear(); inflight.clear(); }

/** DIAGNOSTIC (audit parity) : injecte un set lié complet DÉJÀ construit (ex. merge P∪M du build
 *  channel-split de explain.ts) dans le cache mémoire, pour éviter un 2e build full-universe. Clé de version
 *  identique au chemin prod. N'affecte PAS la prod (appelé uniquement par scripts/audit/*). */
export async function primeV4LinkedCache(kType: number, full: Set<number>): Promise<void> {
  memLinked.set(kType, { version: await v4Version(), full });
}
