// Нормалізація артикульних номерів — видалення пробілів та дефісів перед порівнянням
export const normalize = (ref: string) => ref.replace(/[\s\-]/g, '').toUpperCase();

export function buildOemSet(
  articles: { articleNumber: string; oemNumbers: { articleNumber: string }[] }[],
): Set<string> {
  const set = new Set<string>();
  for (const a of articles) {
    set.add(normalize(a.articleNumber));
    for (const oe of a.oemNumbers) {
      if (oe.articleNumber) set.add(normalize(oe.articleNumber));
    }
  }
  return set;
}

export function matchesOemSet(
  p: { sku: string | null; code: string | null; crossCode: string | null },
  oemSet: Set<string>,
): boolean {
  const refs: string[] = [];
  if (p.sku)  refs.push(p.sku);
  if (p.code) refs.push(p.code);
  if (p.crossCode) {
    refs.push(
      ...p.crossCode
        .split(/[,\r\n]+/)
        .map(r => r.trim())
        .filter(r => r.length > 0)
        // Видалення брендових префіксів типу "BOSCH: ", "NGK: " перед нормалізацією
        .map(r => r.replace(/^[A-Z][A-Z\s\.\+\-]*:\s*/, '')),
    );
  }
  return refs.some(r => oemSet.has(normalize(r)));
}
