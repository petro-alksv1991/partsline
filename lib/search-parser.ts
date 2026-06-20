/**
 * Parser de requêtes de recherche pièces.
 *
 * Extrait (brand, oemRef, keywords) d'une requête libre de façon à permettre
 * des requêtes combinées : "bosch filtre à air", "NRF A0032309011", etc.
 *
 * Design : fonctions pures, testables sans DB.
 * La liste de marques est chargée une fois au démarrage via loadBrandSet().
 */

import logger from './logger';

// ── Types ────────────────────────────────────────────────────────────────────

export interface ParsedQuery {
  brand:    string | null;   // nom canonique (MAJUSCULES, ex: "BOSCH")
  oemRef:   string | null;   // référence normalisée (sans séparateurs, ex: "A6510903152")
  keywords: string[];        // tokens texte résiduels (minuscules, ≥3 chars, sans chiffres seuls)
  raw:      string;          // requête originale inchangée
}

// ── Aliases de marques ───────────────────────────────────────────────────────

/**
 * Mappe un token détecté vers son nom canonique utilisé dans les titres produit.
 *
 * BILSTEIN → FEBI
 *   Dans ce catalogue, "BILSTEIN" seul apparaît uniquement en tant que partie
 *   de "FEBI BILSTEIN". Il n'existe aucun produit BILSTEIN indépendant
 *   (amortisseurs ThyssenKrupp absents du catalogue). Aliaser vers "FEBI"
 *   garantit que la condition titre (`ILIKE '%FEBI%'`) couvre l'ensemble des
 *   produits FEBI BILSTEIN.
 *
 * HENGST → HENGST FILTER
 *   Tous les produits HENGST ont "HENGST FILTER" dans leur titre. L'alias
 *   utilise la forme complète pour une correspondance plus précise.
 */
export const BRAND_ALIASES: Record<string, string> = {
  'BILSTEIN':     'FEBI',
  'HENGST':       'HENGST FILTER',
};

// ── Règles positionnelles ────────────────────────────────────────────────────

/**
 * Brands reconnues UNIQUEMENT en début ou fin de requête.
 * Ces tokens sont trop courts ou trop communs pour être détectés au milieu
 * d'une phrase descriptive sans risquer un faux positif.
 *
 * Exemples :
 *   "ina roulement"          → brand=INA  (position 0 = OK)
 *   "roulement de trans ina" → brand=null (position 3/5 = ambiguë → ignoré)
 *   "ate frein"              → brand=ATE  (position 0 = OK)
 *   "filtre ate huile"       → brand=null (position 1/2 = milieu = ignoré)
 */
export const POSITIONAL_BRANDS = new Set<string>([
  'INA', 'ATE', 'ABE', 'WAGNER',
  'NK', 'ZF',   // 2 chars : trop courts pour matcher en milieu de phrase
]);

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Strip séparateurs + uppercase : "651 090 31 52" → "6510903152" */
function normalizeRef(t: string): string {
  return t.replace(/[\s\-\.]/g, '').toUpperCase();
}

/**
 * Un token est "OEM-ish" si sa présence dans la requête s'explique mieux
 * par un code de référence que par du texte descriptif :
 *   - contient au moins un chiffre (ex: "651", "A0032309011")
 *   - OU est une seule lettre (préfixe OEM : "A" dans "A 651 090 31 52")
 */
function isOemishToken(t: string): boolean {
  return /\d/.test(t) || /^[A-Za-z]$/.test(t);
}

// ── Fonction principale ──────────────────────────────────────────────────────

/**
 * Parse une requête libre en (brand, oemRef, keywords).
 *
 * @param raw      - Requête brute de l'utilisateur
 * @param brandSet - Set de marques connues (chargé depuis DB via loadBrandSet())
 *
 * Comportement :
 * - La marque est cherchée token par token (première trouvée gagne).
 * - Les refs OEM sont détectées par longueur + présence de chiffres,
 *   ou par jointure de tokens numériques adjacents.
 * - Les tokens résiduels (≥3 chars, pas de chiffres seuls) deviennent keywords.
 */
export function parseQuery(raw: string, brandSet: Set<string>): ParsedQuery {
  const trimmed = raw.trim();
  const tokens  = trimmed.split(/\s+/).filter(t => t.length > 0);
  const n       = tokens.length;

  // ── 1. Détection marque ───────────────────────────────────────────────────
  let brand:    string | null = null;
  let brandIdx: number        = -1;

  for (let i = 0; i < n; i++) {
    const upper = tokens[i].toUpperCase();
    if (!brandSet.has(upper)) continue;

    if (POSITIONAL_BRANDS.has(upper)) {
      // Marque positionnelle acceptée si :
      //   - premier ou dernier token de la requête, OU
      //   - requête courte (≤3 tokens) : usage volontaire et précis,
      //     pas une phrase descriptive naturelle
      // Au milieu d'une requête de 4+ mots → traité comme mot résiduel.
      if (i === 0 || i === n - 1 || n <= 3) {
        brand    = upper;
        brandIdx = i;
        break;
      }
      continue; // position ambiguë dans phrase longue → ignorer
    }

    brand    = upper;
    brandIdx = i;
    break;
  }

  // Appliquer l'alias : remplace le token détecté par le nom canonique du titre.
  // Ex : BILSTEIN → FEBI, HENGST → HENGST FILTER
  if (brand !== null && brand in BRAND_ALIASES) {
    brand = BRAND_ALIASES[brand];
  }

  // ── 2. Tokens résiduels (sans la marque) ─────────────────────────────────
  const rest = tokens.filter((_, i) => i !== brandIdx);

  // ── 3. Détection ref OEM ─────────────────────────────────────────────────
  let oemRef:     string | null   = null;
  const oemIdxs:  Set<number>     = new Set();

  // Stratégie A : token unique suffisamment long (≥5 chars stripped) + chiffre
  for (let i = 0; i < rest.length; i++) {
    const stripped = normalizeRef(rest[i]);
    if (stripped.length >= 5 && /\d/.test(stripped)) {
      oemRef = stripped;
      oemIdxs.add(i);
      break;
    }
  }

  // Stratégie B : joindre des tokens OEM-ish consécutifs (ex: "651 090 31 52")
  if (!oemRef) {
    let start = -1;
    for (let i = 0; i <= rest.length; i++) {
      const inGroup = i < rest.length && isOemishToken(rest[i]);
      if (inGroup && start === -1) {
        start = i;
      } else if (!inGroup && start !== -1) {
        const span   = rest.slice(start, i);
        const joined = normalizeRef(span.join(''));
        if (joined.length >= 5 && /\d/.test(joined)) {
          oemRef = joined;
          for (let j = start; j < i; j++) oemIdxs.add(j);
        }
        start = -1;
        if (oemRef) break;
      }
    }
  }

  // ── 4. Keywords : tokens résiduels textuels ───────────────────────────────
  const keywords = rest
    .filter((_, i) => !oemIdxs.has(i))
    .map(t => t.toLowerCase())
    .filter(t => t.length >= 3 && !/^[\d\-\.]+$/.test(t));

  return { brand, oemRef, keywords, raw: trimmed };
}

// ── Chargement dynamique depuis DB ───────────────────────────────────────────

let _brandCache: Set<string> | null = null;

/**
 * Charge la liste de marques depuis les clés crossCode en DB.
 * Résultat mis en cache en mémoire pour toute la durée du process.
 *
 * Critères d'inclusion :
 *   - Clé crossCode en un seul "token" (pas d'espace, pas de virgule)
 *   - 3–20 chars, au moins 2 lettres consécutives, ne commence pas par un chiffre
 *   - ≥10 occurrences (évite les labels rares/corrompus)
 *   - Exclure les marques OEM véhicule (VW, MERCEDES, BMW…) — ne sont pas des
 *     fournisseurs de pièces détachées
 *   - Exclure les mots génériques (FILTER, BLUE, CLEAN, PARTS…)
 *
 * Log un warning si la liste dépasse 100 entrées.
 */
export async function loadBrandSet(): Promise<Set<string>> {
  if (_brandCache) return _brandCache;

  const { prisma } = await import('./prisma');

  // Marques véhicule OEM — apparaissent dans crossCode comme labels de refs OEM,
  // pas comme fournisseurs de pièces détachées aftermarket.
  const OEM_VEHICLE = new Set([
    'VOLKSWAGEN', 'MERCEDES', 'BMW', 'AUDI', 'SKODA', 'SEAT',
    'OPEL', 'VAUXHALL', 'PEUGEOT', 'FIAT', 'VOLVO', 'NISSAN',
    'TOYOTA', 'HONDA', 'PORSCHE', 'MITSUBISHI', 'CITROEN', 'SUZUKI',
    'MAZDA', 'HYUNDAI', 'CHEVROLET', 'DACIA', 'LANCIA', 'CHRYSLER',
    'DODGE', 'JEEP', 'GMC', 'SUBARU', 'LEXUS', 'SAAB', 'LADA',
    'OEMPARTS', 'AMAZON', 'GENERAL', 'FORD',
  ]);

  // Tokens trop génériques pour identifier une marque de façon fiable
  const GENERIC = new Set([
    'FILTER', 'FILTERS', 'BLUE', 'PRINT', 'MEAT', 'DORIA', 'CLEAN',
    'CALIPER', 'HANS', 'PRIES', 'PAGID', 'BECK', 'HAZELL', 'MAGNETI',
    'MARELLI', 'AUTOMOTIVE', 'GERMANY', 'GROUP', 'PARTS', 'BRAKING',
    'EUROPE', 'QUALITY', 'COMPONENTS', 'ENGINEERING', 'PERFORMANCE',
    'BUDWEG', 'BORG', 'QUINTON', 'HELLA', 'UNITED', 'KINGDOM',
  ]);

  const products = await prisma.product.findMany({
    where:  { isActive: true, crossCode: { not: null } },
    select: { crossCode: true },
  });

  const counts = new Map<string, number>();
  for (const p of products) {
    const lines = (p.crossCode ?? '').split(/[\r\n]+/);
    for (const line of lines) {
      const colon = line.indexOf(':');
      if (colon < 2) continue;
      const key = line.slice(0, colon).trim().toUpperCase();

      // Single-word key (no space, no comma) — parser matches one token at a time
      if (
        key.length >= 3 && key.length <= 20 &&
        !key.includes(' ') && !key.includes(',') &&
        /[A-Z]{2}/.test(key) &&
        !/^\d/.test(key)
      ) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }

  const brands = new Set<string>();
  let excludedOem = 0;
  let excludedGeneric = 0;
  for (const [key, count] of counts) {
    if (count < 10)               continue;
    if (OEM_VEHICLE.has(key))     { excludedOem++;     continue; }
    if (GENERIC.has(key))         { excludedGeneric++; continue; }
    brands.add(key);
  }

  const logFn = brands.size > 100 ? logger.warn.bind(logger) : logger.info.bind(logger);
  logFn(
    { size: brands.size },
    `BRAND_CACHE: loaded ${brands.size} brands (excluded: ${excludedOem} OEM vehicle brands, ${excludedGeneric} generic tokens)`,
  );

  _brandCache = brands;
  return brands;
}

/** Vide le cache (tests / rechargement forcé) */
export function clearBrandCache(): void {
  _brandCache = null;
}
