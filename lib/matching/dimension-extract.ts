/**
 * EXTRACTION DE DIMENSIONS LOCALES (champ `Product.description`).
 *
 * Pourquoi : le gate T2 est en fail-open sur ~76 % des proxies freinage visibles parce que TecDoc n'a
 * PAS les critères des pièces Shafer. Or nos propres fiches les portent déjà, sous forme structurée
 * (relevés prod 2026-08-02) — c'est la seule source dimensionnelle disponible sans le fichier fournisseur.
 * Cf. docs/LIVE_FP_TRIAGE_2026-08-02.md §4.
 *
 * Formats rencontrés en base :
 *   Shafer  : « Longueur (A) - 305  Largeur (B) - 146  Hauteur (H) - 87 »
 *             « Diamètre extérieur (A) - 87  Hauteur (H) - 100 »
 *             « Largeur [mm] - 163,2  Hauteur [mm] - 67  Côté de montage - Avant »
 *   TecDoc  : « Longueur [mm] 352  Largeur [mm] 264,0  Hauteur [mm] 57,3 »
 *             « Diamètre du boîtier [mm] 86,5  Axe de carrosserie Arrière »
 *
 * ⚠️ PIÈGE MAJEUR — dimensions d'EMBALLAGE. Les fiches TecDoc mélangent la pièce et son carton :
 *   « Largeur de l'emballage [cm] 75,0 », « Hauteur de l'emballage [cm] 365,0 ». Les prendre pour la
 *   pièce produirait des comparaisons absurdes (donc des masquages faux = FN). Elles sont exclues par
 *   construction : le motif n'autorise entre le mot-clé et la valeur qu'un marqueur « (X) » ou
 *   « [mm]/[cm] » — « de l'emballage » rompt la correspondance. Un garde explicite double la sécurité.
 *
 * DOCTRINE : extraction PURE et CONSERVATRICE. Aucune décision ici. En cas d'ambiguïté on ne renvoie
 * RIEN (null) plutôt qu'une valeur douteuse : une dimension absente = fail-open en aval, une dimension
 * FAUSSE = faux négatif. Le silence est toujours le choix sûr.
 */
import type { Axle, BrakeCrit } from './brake-variants';

export interface LocalDims {
  /** Panneau / plaquette : longueur, largeur, hauteur (mm). */
  l: number | null;
  w: number | null;
  h: number | null;
  /** Filtre cylindrique : diamètres extérieur / intérieur (mm). */
  od: number | null;
  id: number | null;
  /** Plaquettes : essieu de montage. */
  axle: Axle;
  /** Nombre de mesures exploitables extraites (indicateur de couverture). */
  fields: number;
  /** Format reconnu (diagnostic du taux de couverture par source). */
  format: 'shafer' | 'tecdoc' | 'mixte' | null;
}

const EMPTY: LocalDims = { l: null, w: null, h: null, od: null, id: null, axle: null, fields: 0, format: null };

const deaccent = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Valeur plausible pour une dimension de pièce en mm (rejette les aberrations de parsing). */
const PLAUSIBLE_MIN = 5;
const PLAUSIBLE_MAX = 900;
function num(raw: string): number | null {
  const n = parseFloat(raw.replace(',', '.'));
  if (!Number.isFinite(n) || n < PLAUSIBLE_MIN || n > PLAUSIBLE_MAX) return null;
  return Math.round(n * 10) / 10;
}

// Mot-clé → champ. Ordre important : les libellés les PLUS spécifiques d'abord (« diametre exterieur »
// avant « diametre »), sinon le générique capterait le spécifique.
const KEYS: Array<{ re: RegExp; field: keyof Pick<LocalDims, 'l' | 'w' | 'h' | 'od' | 'id'> }> = [
  { re: /diametre\s+(?:exterieur|du\s+boitier)/, field: 'od' },
  { re: /diametre\s+interieur(?:\s+(?:superieur|inferieur|a\s+la\s+base))?/, field: 'id' },
  { re: /diametre\s+maximal/, field: 'od' },
  { re: /longueur(?:\s+globale)?/, field: 'l' },
  { re: /largeur/, field: 'w' },
  { re: /hauteur/, field: 'h' },
];

// Entre le mot-clé et le nombre : au plus un repère « (A) » (Shafer) et/ou une unité « [mm] », plus un
// tiret optionnel. Tout autre mot (« de l'emballage », « du joint »…) fait échouer la correspondance.
const GAP = String.raw`(?:\s*\([A-Za-z]\))?(?:\s*\[(mm|cm)\])?\s*[-–:]?\s*`;
const NUMBER = String.raw`(\d+(?:[.,]\d+)?)`;

/** Interdit absolu : tout ce qui décrit le colis, pas la pièce. */
const PACKAGING = /emballage|packaging|colis|pack\./;

function extractField(text: string, re: RegExp): number | null {
  // Toutes les occurrences : une fiche répète souvent la même cote (parfois arrondie différemment).
  // On retient la PREMIÈRE valeur plausible — les répétitions ultérieures sont redondantes.
  const rx = new RegExp(re.source + GAP + NUMBER, 'g');
  let m: RegExpExecArray | null;
  while ((m = rx.exec(text)) !== null) {
    const unit = m[1];
    if (unit === 'cm') continue;                    // le carton, jamais la pièce
    // Garde explicite : contexte immédiat avant le mot-clé (protège si le motif évoluait).
    const before = text.slice(Math.max(0, m.index - 30), m.index + 40);
    if (PACKAGING.test(before)) continue;
    const v = num(m[2]);
    if (v != null) return v;
  }
  return null;
}

function extractAxle(text: string): Axle {
  // « Côté de montage - Avant », « Côté d'installation - Arrière », « Axe de carrosserie Devant »
  const m = text.match(/(?:cote\s+(?:de\s+montage|d'installation|d'assemblage)|axe\s+de\s+carrosserie|essieu)[^a-z]{0,12}(avant|arriere|devant|arriere)/);
  if (!m) return null;
  const v = m[1];
  if (v === 'arriere') return 'AR';
  if (v === 'avant' || v === 'devant') return 'AV';
  return null;
}

/**
 * Extrait les cotes de la pièce depuis un texte libre de fiche produit.
 * Conservateur : renvoie `null` par champ dès qu'il y a le moindre doute (unité cm, valeur aberrante,
 * contexte emballage). Ne lève jamais.
 */
export function extractDimsFromText(text: string | null | undefined): LocalDims {
  if (!text || text.length < 8) return EMPTY;
  const t = deaccent(text);

  const out: LocalDims = { ...EMPTY };
  for (const { re, field } of KEYS) {
    if (out[field] != null) continue;               // premier libellé (le plus spécifique) gagne
    const v = extractField(t, re);
    if (v != null) out[field] = v;
  }
  out.axle = extractAxle(t);

  out.fields = [out.l, out.w, out.h, out.od, out.id].filter(x => x != null).length;
  if (out.fields === 0 && out.axle == null) return EMPTY;

  // Format : le repère « (A) » suivi d'un tiret est la signature Shafer ; « [mm] » sans tiret, TecDoc.
  const shafer = /\([a-z]\)\s*-\s*\d/.test(t);
  const tecdoc = /\[mm\]\s*\d/.test(t);
  out.format = shafer && tecdoc ? 'mixte' : shafer ? 'shafer' : tecdoc ? 'tecdoc' : null;
  return out;
}

/**
 * Projection vers `BrakeCrit` — le type consommé par les chips de variante (`computeBrakeVariants`).
 * Les cotes cylindriques sont portées par les champs DÉDIÉS `od`/`id` (jamais repliées sur l/w :
 * comparer un diamètre à une largeur produirait des regroupements absurdes). `disc` reste null :
 * le Ø de disque de frein est un critère de LIEN TecDoc, absent de nos descriptions.
 */
export function toBrakeCrit(d: LocalDims): BrakeCrit {
  return { axle: d.axle, disc: null, l: d.l, w: d.w, h: d.h, od: d.od, id: d.id };
}

/** Exploitable pour une décision : ≥2 cotes concordables (une seule ne discrimine pas). */
export const isUsableForGate = (d: LocalDims): boolean =>
  [d.l, d.w, d.h].filter(x => x != null).length >= 2 || [d.od, d.h].filter(x => x != null).length >= 2;

/**
 * Mismatch PROUVÉ entre deux jeux de cotes locales : essieux opposés, OU au moins une cote présente
 * des DEUX côtés qui s'écarte de plus de `tolMm`.
 *
 * Sens de la charge de la preuve : `false` = « pas de preuve de mismatch », ce qui inclut le cas
 * indécidable (aucune cote partagée). Le gate ne masque que sur `true` → aucune cote commune ⇒ jamais
 * de masquage. C'est ce qui rend l'usage FN-safe : l'absence de donnée ne condamne jamais une pièce.
 */
export function localDimsHardMismatch(a: LocalDims, b: LocalDims, tolMm: number): boolean {
  if (a.axle && b.axle && a.axle !== b.axle) return true;
  for (const k of ['l', 'w', 'h', 'od', 'id'] as const) {
    const x = a[k], y = b[k];
    if (x == null || y == null) continue;
    if (Math.abs(x - y) > tolMm) return true;
  }
  return false;
}
