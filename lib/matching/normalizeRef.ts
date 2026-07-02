/**
 * Normalisation de référence UNIQUE et partagée pour tout le matching TecDoc (MATCHING_V2).
 * uppercase + suppression de tout caractère non alphanumérique. AUCUNE troncature.
 * Remplace les normalisations ad hoc de matching (lib/oem-match `normalize`, lib/normalize
 * `normalizePartCode` — comportement byte-identique). Les parseurs à sémantique différente
 * (lib/crosscodes après ":", lib/product-search) ne sont PAS concernés.
 *
 * Invariants (cf. tests) : "06H 903 137 C" ≡ "06H903137C" ; "562103768R" stable ; pas de perte.
 */
export function normalizeRef(ref: string | null | undefined): string {
  if (!ref) return '';
  return ref.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
