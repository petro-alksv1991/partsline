/**
 * SHAFER-CROSS (MATCHING_V3) — pont de cross-référence article-niveau.
 * Source : lib/matching/shafer-cross.json (généré par scripts/build-shafer-cross.ts depuis le .xls Shafer).
 * Format fichier : { [refShaferNorm]: [n°ÉquivalentNorm, …] }.
 *
 * On INVERSE en mémoire : chaque n° (réf Shafer OU équivalent cité) → groupe(s) d'équivalence.
 * Ainsi le pont couvre les Shafer ET les marques citées comme équivalents (MANN, KNECHT, FEBI…).
 * crossEquivalents(n) = tous les n° de la même pièce (union des groupes contenant n), n exclu.
 *
 * Tous les numéros sont déjà NORMALISÉS (normalizeRef : MAJUSCULE + alphanumérique). L'appelant
 * doit passer un n° normalisé. Chargement paresseux, une seule fois par process (cache module).
 */
// Import direct du JSON (resolveJsonModule) → asset garanti bundlé au déploiement (aucun fs/chemin runtime).
import rawCross from './shafer-cross.json';

type Loaded = { member2groups: Map<string, number[]>; groups: string[][]; shaferRefs: Set<string> };
let loaded: Loaded | null = null;
const EMPTY: ReadonlySet<string> = new Set<string>();

function load(): Loaded {
  if (loaded) return loaded;
  const raw = rawCross as Record<string, string[]>;
  const groups: string[][] = [];
  const member2groups = new Map<string, number[]>();
  const shaferRefs = new Set<string>(Object.keys(raw)); // LES CLÉS = réfs Shafer (produit Shafer) ; les valeurs = équivalents cités (marques connues)
  for (const ref of Object.keys(raw)) {
    const g = [ref, ...raw[ref]];
    const gi = groups.push(g) - 1;
    for (const m of g) { const a = member2groups.get(m); if (a) a.push(gi); else member2groups.set(m, [gi]); }
  }
  loaded = { member2groups, groups, shaferRefs };
  return loaded;
}

/** Le n° (normalisé) figure-t-il dans la table de cross-référence (réf Shafer ou équivalent) ? */
export function inCrossIndex(num: string): boolean {
  if (!num) return false;
  return load().member2groups.has(num);
}

/** Le n° (normalisé) est-il une RÉF Shafer (clé du fichier = produit Shafer), et non un simple équivalent cité ? */
export function isShaferRef(num: string): boolean {
  if (!num) return false;
  return load().shaferRefs.has(num);
}

/** Groupe d'équivalence du n° (normalisé) : tous les n° de la même pièce, n exclu. */
export function crossEquivalents(num: string): ReadonlySet<string> {
  if (!num) return EMPTY;
  const { member2groups, groups } = load();
  const gis = member2groups.get(num);
  if (!gis) return EMPTY;
  const out = new Set<string>();
  for (const gi of gis) for (const m of groups[gi]) out.add(m);
  out.delete(num);
  return out;
}

/** Diagnostic (tests/mesures) : nombre de numéros couverts. */
export function crossIndexSize(): number { return load().member2groups.size; }
