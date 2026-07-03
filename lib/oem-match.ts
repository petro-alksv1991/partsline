// Нормалізація референса для зіставлення — ідентична SQL-функції normalize_code
// (regexp_replace(upper(s), '[^A-Z0-9]', '', 'g')): прибирає УСІ не-алфанумеричні
// символи, не лише пробіли й дефіси. Це покриває внутрішню пунктуацію в crossCode
// (напр. "116 050 0165/HD" → "1160500165HD", "WK 820/16" → "WK82016"), яку TecDoc
// віддає без роздільників — інакше такі референси давали хибний негатив.
//
// УВАГА — кілька функцій normalize-* з РІЗНИМИ ролями, не зливати:
//   normalize (тут)             — OEM-зіставлення: прибирає ВСЮ не-алфанумерику.
//   normalizeWords (category-match) — слова назв категорій: акценти+множина+стоп-слова.
//   normalizeRef (search-parser)    — токен запиту: лише пробіли/дефіси/крапки.
//   normalizeOemQuery (search/page) — рядок запиту: лише пробіли/дефіси/крапки.
//   normalizePartCode (autocomplete)— код після ":": прибирає не-алфанумерику.
export const normalize = (ref: string) => ref.toUpperCase().replace(/[^A-Z0-9]/g, '');

// Числові префікси родин двигунів Mercedes у OEM-номерах (A651xxx, A642xxx…).
// Використовується для виявлення несумісних статей та OEM-скорингу.
export const ENGINE_FAMILIES: Record<string, string[]> = {
  '651': ['651'],  // OM651 — diesel 2.2 (Sprinter W906/W907, Vito W447, C/E-Class)
  '642': ['642'],  // OM642 — diesel 3.0 V6 (ML, GL, E-Class W211/W212)
  '271': ['271'],  // M271  — essence 1.8 (C-Class W203/W204, E-Class W211)
  '272': ['272'],  // M272  — essence V6 (E/S/CLS-Class)
  '654': ['654'],  // OM654 — diesel 2.0 (C-Class W206, E-Class W213, GLC X253)
  '646': ['646'],  // OM646 — diesel CDI 4-cyl (Sprinter W906, Vito W639, E-Class W211)
  '611': ['611'],  // OM611 — diesel CDI 1ère gen (C/E-Class W202/W210, Sprinter W901)
  '612': ['612'],  // OM612 — diesel CDI 5-cyl 1ère gen (E-Class W210, ML W163)
  '639': ['639'],  // OM639 — diesel CDI V6 compact (Vito W639)
  '661': ['661'],  // OM661/662 — diesel ancien (Sprinter pré-2000, Vito W638)
};

// Витягує код двигуна з анкерованої позиції OEM-номера:
// перші 3 цифри після необов'язкового префіксу "A".
//
// Приклади:
//   "A6420923001" → "642"   (OM642 — несумісний на OM651)
//   "A6510903152" → "651"   (OM651 — підтверджений)
//   "9064210400"  → "906"   (шасі Sprinter 906 — НЕ код двигуна, нейтральний)
//   "F026402838"  → null    (не починається з цифри, нейтральний)
//
// Навіщо: include("642") на "9064210400" дає хибне спрацьовування —
// "642" є на позиціях 3–5, але це збіг суфіксу, а не код двигуна.
// Справжні OEM-номери Mercedes завжди кодують двигун у перших 3 цифрах після "A".
export function extractEngineCode(n: string): string | null {
  return n.match(/^A?(\d{3})/)?.[1] ?? null;
}

export function getRefs(
  p: { sku: string | null; code: string | null; crossCode: string | null },
): string[] {
  const refs: string[] = [];
  if (p.sku)  refs.push(p.sku);
  if (p.code) refs.push(p.code);
  if (p.crossCode) {
    refs.push(
      ...p.crossCode
        .split(/[,;\r\n]+/)
        .map(r => r.trim())
        .filter(r => r.length > 0)
        // Видалення брендового префіксу "ЛЕЙБЛ: код" перед нормалізацією.
        // Знімає все до першого ":" ЛИШЕ якщо:
        //   (?=[^:]*[A-Za-z]) — лейбл містить хоча б одну літеру → це марка,
        //                       а не числовий OE-реф (захист від хибного зрізу),
        //   (?=[A-Za-z0-9])   — після ":" йде реальний код.
        // Покриває марки будь-якого регістру/з акцентами/& / ( ) ("BORG & BECK:",
        // "Bendix:", "AD KÜHNER:", "Numéro du fabricant:") — на відміну від старого
        // ALL-CAPS патерну. Реф із ":" в кінці ("8K0 407 509 R:") НЕ зрізається
        // (lookahead коду провалюється) — захист аномалії F1.
        .map(r => r.replace(/^(?=[^:]*[A-Za-z])[^:]+:\s*(?=[A-Za-z0-9])/, '')),
    );
  }
  return refs;
}

// LIMITE STRUCTURELLE — pollution de l'oemSet par sous-composants universels
//
// TecDoc renvoie, pour un kType donné, tous les articles associés y compris des
// sous-composants génériques (coussinets, joints d'arbre, embrayages magnétiques,
// valves de réglage…) dont les oemNumbers couvrent des milliers de marques/véhicules
// (ex. « Joint d'étanchéité, arbre du compresseur » = 4152 oemNumbers). Ces refs
// multi-marques coïncident avec le crossCode de produits du stock NON compatibles
// → faux positif score≥1 (ex. NRF 320024 / NISSENS 890717 remontant sur l'Audi 26848
// parce qu'un coussinet ACAUTO du node compresseur porte leurs refs Renault).
//
// FIX (2026-07-02, docs/gate-fix-compresseurs.md) — blocklist de TYPES de sous-composants,
// catégorie-agnostique, appliquée sur genericArticleDescription : un article ne contribue
// PAS ses oemNumbers à l'oemSet si sa description contient un terme de la blocklist. Son
// articleNumber reste TOUJOURS (protège les produits matchant via leur propre n° d'article).
// Activé par l'option { excludeSubcomponentOems: true } depuis la route.
//
// Garde-fou anti-faux-négatif (dans route.ts, pas ici) : un produit légitime peut ne matcher
// son véhicule QUE via un sous-composant → il serait retiré à tort. La route « rescape » les
// seuls produits retirés par le filtre dont le n° d'article est RÉELLEMENT lié au véhicule
// (countArticleVehicleLinkage > 0). Scan FN 34 kTypes × 91 catégories = 0 faux négatif.
export const SUBCOMPONENT_BLOCKLIST = [
  'coussinet', 'joint', 'bague', 'embrayage magnetique', 'galet',
  'kit de reparation', 'douille', 'silentbloc', 'silent bloc', 'valve de reglage',
] as const;

const deaccent = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Vrai si la description d'article TecDoc désigne un sous-composant universel (voir blocklist).
export function isSubcomponentDescription(desc?: string | null): boolean {
  if (!desc) return false;
  const d = deaccent(desc);
  return SUBCOMPONENT_BLOCKLIST.some(t => d.includes(t));
}

export function buildOemSet(
  articles: { articleNumber: string; oemNumbers: { articleNumber: string }[]; genericArticleDescription?: string | null }[],
  opts?: { excludeSubcomponentOems?: boolean },
): Set<string> {
  const set = new Set<string>();
  for (const a of articles) {
    set.add(normalize(a.articleNumber)); // n° d'article TOUJOURS présent
    // Sous-composant (coussinet/joint…) → on n'injecte PAS ses oemNumbers multi-marques.
    if (opts?.excludeSubcomponentOems && isSubcomponentDescription(a.genericArticleDescription)) continue;
    for (const oe of a.oemNumbers) {
      if (oe.articleNumber) set.add(normalize(oe.articleNumber));
    }
  }
  return set;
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
    const n    = normalize(oem.articleNumber);
    const code = extractEngineCode(n);
    if (code === prefix)                            hasConfirmed    = true;
    if (incompatibleCodes.some(c => code === c))   hasIncompatible = true;
  }

  if (hasConfirmed)    return 2;
  if (hasIncompatible) return 0;
  return 1;
}

/**
 * Повертає числову оцінку збігу OEM для сортування результатів.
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

    const code = extractEngineCode(n);
    if (code === prefix)                              hasConfirmed    = true;
    else if (incompatibleCodes.some(c => code === c)) hasIncompatible = true;
  }

  if (!hasMatch)      return -1;
  if (hasConfirmed)   return 2;
  // Несумісний двигун перекриває нейтральний збіг (наприклад: code="108288" → нейтральний,
  // але crossCode містить A642... → несумісний). Math.max(1, 0)=1 був хибним.
  if (hasIncompatible) return 0;
  return 1;
}
