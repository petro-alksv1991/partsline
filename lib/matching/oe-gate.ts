// ─── Gate de cohérence OE (MATCHING_OE_GATE) — post-filtre anti sur-largeur ─────────────────────────
// Cause racine de ~40% des FP (mesuré POC 2026-07-21) : notre index colle des dizaines de JUMEAUX cross-réf
// à chaque pièce. Un jumeau lie le véhicule → la pièce s'affiche, même si ELLE n'y va pas (ex. SB23746,
// SX4392, filtres carburant FP). TecDoc, en DIRECT, est correct — c'est notre expansion qui sur-matche.
// GATE : après le matching, on GARDE une pièce compatible SSI (a) son identité PROPRE (marque en TecDoc)
// lie le véhicule, OU (b) elle porte un OE CONSTRUCTEUR du véhicule. Sinon (montrée seulement via jumeau
// sans OE) → cachée. FAIL-OPEN partout (erreur/donnée absente → ne rien cacher). Ne touche PAS la
// granularité (variantes own-link) → c'est le rôle des chips. Post-filtre, aucune décision de matching.
import { productIdentity, productOwnIdentity, getLinkedLegacyIds } from './v4';
import { fetchVehicleOeSet, fetchArticleOeSet } from './engine';
import type { StockLike } from './engine';

// Périmètre du gate : catégories où la mesure shadow prod (2026-07-21) prouve un retrait PROPRE à faible
// risque FN — filtres : 2-6 % cachés, OE constructeur + lien propre fiables. On EXCLUT les plaquettes
// (shadow = 25 % cachés MAIS FN-risqué : beaucoup de plaquettes n'exposent pas d'OE et le lien propre
// échoue par écart de marque → la granularité freinage relève des chips dimension, pas du gate). Élargir
// ce set UNIQUEMENT avec une mesure shadow à l'appui de la catégorie ajoutée.
const OE_GATE_SLUGS = new Set(['filtres-air', 'filtre-d-habitacle', 'filtres-huiles', 'filtres-carburant']);
export const isOeGateSlug = (slug: string | null | undefined): boolean => OE_GATE_SLUGS.has(String(slug ?? ''));

/**
 * Renvoie l'ensemble des ids produits à CACHER (montrés seulement via jumeau, sans OE véhicule ni lien
 * propre). FN-safe : un produit sans OE exploitable N'EST caché que s'il n'a PAS non plus de lien propre.
 * @param products produits classés COMPATIBLES (véhicule-spécifiques) de la catégorie
 */
export async function oeGateHidden<T extends StockLike>(
  products: T[], kType: number, nodeIds: number[], engineIds?: number[],
): Promise<Set<number>> {
  const hidden = new Set<number>();
  if (!products.length) return hidden;
  let vehOe: Set<string>;
  try { vehOe = await fetchVehicleOeSet(kType, nodeIds, { engineIds }); } catch { return hidden; }
  if (vehOe.size === 0) return hidden;                       // pas d'OE véhicule connu → fail-open

  const ownByProduct = new Map<number, number[]>();
  const oeLidsByProduct = new Map<number, number[]>();
  const allOwn: number[] = []; const allOeLids = new Set<number>();
  for (const p of products) {
    const own = productOwnIdentity(p);
    ownByProduct.set(p.id, own); allOwn.push(...own);
    const { primary, tolerant } = productIdentity(p);
    const oeLids = own.length ? own : [...primary, ...tolerant]; // OE propres (marque) sinon OE de l'identité
    oeLidsByProduct.set(p.id, oeLids); for (const l of oeLids) allOeLids.add(l);
  }

  let ownLinked: Set<number>; let oeMap: Map<number, Set<string>>;
  try {
    [ownLinked, oeMap] = await Promise.all([
      getLinkedLegacyIds(kType, allOwn, engineIds),          // lié en direct (cache DB, déjà chaud)
      fetchArticleOeSet([...allOeLids]),                     // OE des articles (batch, caché)
    ]);
  } catch { return hidden; }                                 // fail-open

  for (const p of products) {
    const own = ownByProduct.get(p.id) ?? [];
    if (own.some(l => ownLinked.has(l))) continue;           // (a) lien PROPRE TecDoc → garder
    const oeLids = oeLidsByProduct.get(p.id) ?? [];
    const hasVehOe = oeLids.some(l => { const s = oeMap.get(l); return s ? [...s].some(o => vehOe.has(o)) : false; });
    if (!hasVehOe) hidden.add(p.id);                          // ni lien propre ni OE véhicule → sur-largeur → cacher
  }
  return hidden;
}
