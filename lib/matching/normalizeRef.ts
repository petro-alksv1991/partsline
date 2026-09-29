/**
 * ЄДИНА спільна нормалізація референса для всього матчингу TecDoc (MATCHING_V2).
 * uppercase + видалення всіх не-алфанумеричних символів. БЕЗ усічення.
 * Замінює ad hoc нормалізації матчингу (lib/oem-match `normalize`, lib/normalize
 * `normalizePartCode` — байт-ідентична поведінка). Парсери з іншою семантикою
 * (обрізання після ":" у lib/normalize, lib/product-search) сюди НЕ входять.
 *
 * Інваріанти (див. тести): "06H 903 137 C" ≡ "06H903137C"; "562103768R" стабільний; без втрат.
 */
export function normalizeRef(ref: string | null | undefined): string {
  if (!ref) return '';
  return ref.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
