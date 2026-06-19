export const normalize = (ref: string) => ref.replace(/[\s\-]/g, '').toUpperCase();

// Числові префікси родин двигунів Mercedes у OEM-номерах (A651xxx, A642xxx…).
// Використовується для виявлення несумісних статей та OEM-скорингу.
export const ENGINE_FAMILIES: Record<string, string[]> = {
  '651': ['651'],  // OM651 — дизель 2.2
  '642': ['642'],  // OM642 — дизель 3.0
  '271': ['271'],  // M271  — бензин 1.8
  '272': ['272'],  // M272  — бензин V6
};

export function getRefs(
  p: { sku: string | null; code: string | null; crossCode: string | null },
): string[] {
  const refs: string[] = [];
  if (p.sku)  refs.push(p.sku);
  if (p.code) refs.push(p.code);
  if (p.crossCode) {
    refs.push(
      ...p.crossCode
        .split(/[,\r\n]+/)
        .map(r => r.trim())
        .filter(r => r.length > 0)
        // Видалення брендових префіксів типу "BOSCH: " перед нормалізацією
        .map(r => r.replace(/^[A-Z][A-Z\s\.\+\-]*:\s*/, '')),
    );
  }
  return refs;
}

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
  return matchAndScoreOemSet(p, oemSet) >= 0;
}

/**
 * Оцінює відповідність OEM-номерів TecDoc артикула коду двигуна.
 *  2 → OEM підтверджує двигун (містить enginePrefix)
 *  1 → нейтральний (без специфічного коду двигуна)
 *  0 → OEM вказує на несумісну родину двигуна
 */
export function scoreArticleOemMatch(
  article: { oemNumbers: { articleNumber: string }[] },
  enginePrefix: string,
): number {
  const prefix            = enginePrefix.toUpperCase();
  const incompatibleCodes = Object.keys(ENGINE_FAMILIES).filter(k => k !== prefix);

  let hasConfirmed    = false;
  let hasIncompatible = false;

  for (const oem of article.oemNumbers) {
    const n = normalize(oem.articleNumber);
    if (n.includes(prefix))                         hasConfirmed    = true;
    if (incompatibleCodes.some(c => n.includes(c))) hasIncompatible = true;
  }

  if (hasConfirmed)    return 2;
  if (hasIncompatible) return 0;
  return 1;
}

/**
 * Як matchesOemSet, але повертає числову оцінку для сортування результатів.
 * -1 → немає збігу
 *  0 → збіг, несумісний двигун
 *  1 → збіг, нейтральний
 *  2 → збіг, двигун підтверджений
 *
 * Без enginePrefix (або якщо prefix не в ENGINE_FAMILIES) повертає 1/-1.
 */
export function matchAndScoreOemSet(
  p: { sku: string | null; code: string | null; crossCode: string | null },
  oemSet: Set<string>,
  enginePrefix?: string,
): number {
  const prefix            = enginePrefix?.toUpperCase();
  const incompatibleCodes = prefix && ENGINE_FAMILIES[prefix]
    ? Object.keys(ENGINE_FAMILIES).filter(k => k !== prefix)
    : [];

  let hasMatch        = false;
  let hasConfirmed    = false;
  let hasIncompatible = false;

  for (const ref of getRefs(p)) {
    const n = normalize(ref);
    if (!oemSet.has(n)) continue;

    hasMatch = true;
    if (!prefix) continue;

    if (n.includes(prefix))                         hasConfirmed    = true;
    else if (incompatibleCodes.some(c => n.includes(c))) hasIncompatible = true;
  }

  if (!hasMatch)      return -1;
  if (hasConfirmed)   return 2;
  // Несумісний двигун перекриває нейтральний збіг (наприклад: code="108288" → нейтральний,
  // але crossCode містить A642... → несумісний). Math.max(1, 0)=1 був хибним.
  if (hasIncompatible) return 0;
  return 1;
}
