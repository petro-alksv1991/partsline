// Спільні хелпери зіставлення «фраза ↔ категорія». Використовуються:
//   - resolveNodeIds у app/api/category/products/route.ts (slug → TecDoc nodeId, matching véhicule)
//   - семантичний пошук категорій у /search (keyword → categoryId)
// Винесено сюди, щоб НЕ дублювати логіку між цими двома місцями.

import logger from './logger';

// Нормалізує рядок у масив слів для нечіткого порівняння:
// знімає акценти, lowercase, залишає слова > 1 символу, обрізає "s" (французькі множини).
export function normalizeWords(str: string): string[] {
  return str
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1)
    .map(w => w.replace(/s$/, ''));
}

// Частка спільних слів (0–1). Якщо ≥ 0.6 — вважаємо збігом.
export function wordMatchScore(a: string[], b: string[]): number {
  const setB = new Set(b);
  const matched = a.filter(w => setB.has(w)).length;
  return matched / Math.max(a.length, b.length, 1);
}

// Стоп-слова французької мови — ігноруються при нечіткому порівнянні назв категорій
export const FR_STOPWORDS = new Set(['de','du','la','le','les','des','d','l','en','et','un','une','au','aux','par','sur','avec','pour','dans','a']);

// Префікси груп TecDoc, що містять ключове слово як підрядок, але механічно не пов'язані
// з категоріями кліматизації/компресора (напр. "Turbocompresseur" ⊃ "compresseur")
export const FALSE_POSITIVE_PREFIXES = ['turbo', 'joint'];

// ── Пряме відображення slug → nodeIds для категорій із нечітким скорингом < 0.6
// навіть із синонімом. Перевірено на 449 фасетах kType=119579 (Sprinter 214 CDI) — 2026-06-20.
export const SLUG_NODEID_OVERRIDE: Record<string, number[]> = {
  // "électriques" усічено → "lectriques" ≠ "electriques"; фасета TecDoc відсутня
  'composants-lectriques-de-la-climatisation':                                    [100243],
  // "réservoir" усічено → "rservoir"; TecDoc не має фасети "réservoir direction".
  // 100199=Crémaillère/pompe (11 арт.) + 100012=Direction (30 арт.)
  'rservoir-de-liquide-de-direction-assiste':                                     [100199, 100012],
  // "température" усічено → "temprature"; 100874 (Module refroidissement) — помилковий →
  // замінено на 100553 (Capteurs/Contact, 14 арт., "Sonde, température du liquide…" ×3)
  'capteur-de-temprature-de-liquide-de-refroidissement-et-sonde-de-temprature-de-liquide-de-refroidissement': [100553],
};

// ── Цільові синоніми: альтернативна фраза для slug із нечітким скорингом < 0.6.
// Дві причини:
//   A) Slug спотворений: акценти зникли при генерації URL (é→пусто, à→пусто)
//      → нормалізований slug не збігається з назвою TecDoc
//   B) Різна термінологія: англіцизм або термін, відмінний від словника TecDoc FR
// Гарантія незалежності: синонім перевіряється ТІЛЬКИ для цього slug
// і ТІЛЬКИ якщо оригінальний score < 0.6 (вже вирішені категорії незмінні).
export const SLUG_SYNONYMS: Record<string, string> = {
  // ── A) Спотворені акценти ─────────────────────────────────────────────────
  // "démarreur" → slug "dmarreur" (é→d-); TecDoc "Démarreur" → nw="demarreur"
  'dmarreur':                                              'demarreur',
  // "réservoirs" → slug "rservoirs"; TecDoc "Réservoir de carburant/pièces détachées"
  // → 3 однакових nodeId (101760, 100216, 101763) повертаються разом
  'rservoirs-de-carburant-et-composants-associs':          'reservoir carburant piece',
  // "étanchéité" → slug "tanchit"; TecDoc "Kit-/bague d'étanchéité d'arbre radial" (100521)
  'joint-d-tanchit-vilebrequin':                           'bague etancheite arbre radial',
  // те саме для joint arbre à cames
  'joint-d-tanchit-arbre-cames':                           'arbre came',
  // "échappement" → slug "chappement"; TecDoc "Recyclage des gaz d'échappement"
  // → 2 nodeId (100791, 100542) повертаються разом
  'composants-de-recirculation-des-gaz-d-chappement':      'recyclage gaz echappement',
  // "d'expansion" → slug правильний, але TecDoc "Vase d'expansion" (100112) score=0.4 оригінал
  'vase-d-expansion-liquide-de-refroidissement':            'vase expansion',
  // ── B) Термінологія TecDoc FR відрізняється ───────────────────────────────
  // "cardan" = homokinetische Welle; TecDoc: "Arbre de transmission" (100062, 100703)
  'cardan':                                                'arbre transmission',
  // англіцизм; TecDoc FR: "Refroidisseur d'air de suralimentation" (100393)
  'intercooler':                                           'refroidisseur air suralimentation',
  // culbuteur = коромисло клапана; TecDoc класифікує як "Réglage de soupape" (100424)
  'culbuteur':                                             'soupape reglage',
  // "rotule" окремо score 0.2; TecDoc "Rotule de suspension" (100581)
  'joints-rotule-et-composants-associs':                   'rotule suspension',
  // "arbre de transmission" підхоплює "filtre" але не "automatique"; "Boîte de vitesse automatique" (100240)
  'filtre-de-transmission-automatique':                    'boite vitesse automatique',
  // "bras oscillant" = точний термін TecDoc (100208) vs "bras de suspension" score 0.33
  'bras-de-suspension-et-composants-associs':              'bras oscillant suspension',
  // "volant moteur" розбавляє score; достатньо "Kit d'embrayage" (100051)
  'kit-d-embrayage-et-volant-moteur':                      'kit embrayage volant',
  // TecDoc: "Joint de couvre-culasse" (100227), не "cache-culbuteurs"
  'joint-de-cache-culbuteurs':                             'joint couvre culasse',
  // "Jeu de pièces pour vidange" (103475) — єдина група vidange-AT у TecDoc
  'kit-de-vidange-d-huile-pour-transmission-automatique':  'jeu pieces vidange',
};

// ── Семантичне зіставлення keyword → categoryId (для /search) ─────────────────

export interface CategoryEntry {
  id:       number;
  slug:     string;
  name:     string;
  words:    string[];    // normalizeWords(name) без стоп-слів, унікальні
  synWords: string[];    // слова синоніма slug (окремо — щоб не розбавляти рекол назви)
  childIds: number[];    // прямі діти (для розширення parent → parent+діти)
}

// Слова з фрази: нормалізує, прибирає стоп-слова, дедуплікує.
function phraseWords(s: string): string[] {
  return [...new Set(normalizeWords(s).filter(w => !FR_STOPWORDS.has(w)))];
}

let _lexicon: CategoryEntry[] | null = null;

// Будує лексикон категорій із DB (назва + slug → нормалізовані слова) + синоніми.
// Кешується в пам'яті процесу (як loadBrandSet). Один DB-запит за весь час роботи.
export async function loadCategoryLexicon(): Promise<CategoryEntry[]> {
  if (_lexicon) return _lexicon;
  const { prisma } = await import('./prisma');
  const cats = await prisma.category.findMany({
    select: { id: true, slug: true, name: true, parentId: true },
  });
  const childrenOf = new Map<number, number[]>();
  for (const c of cats) {
    if (c.parentId != null) {
      const arr = childrenOf.get(c.parentId) ?? [];
      arr.push(c.id);
      childrenOf.set(c.parentId, arr);
    }
  }
  _lexicon = cats.map(c => {
    const syn = SLUG_SYNONYMS[c.slug];
    return {
      id: c.id, slug: c.slug, name: c.name,
      words:    phraseWords(c.name),
      synWords: syn ? phraseWords(syn) : [],
      childIds: childrenOf.get(c.id) ?? [],
    };
  });
  logger.info({ size: _lexicon.length }, 'CATEGORY_LEXICON loaded');
  return _lexicon;
}

export function clearCategoryLexicon(): void { _lexicon = null; }

// Результат семантичного зіставлення: id категорії + її нащадки (для фільтра).
export interface CategoryMatch {
  categoryIds: number[];   // [matched.id, ...childIds] — розширення parent → діти
  slug:        string;
  matchedWords: string[];  // слова keyword, що збіглися (для перевірки «літерал покриває?»)
  score:       number;
}

// Мінімальний рекол по словах КАТЕГОРІЇ (скільки слів назви покрито keywords).
// 0.5 + обов'язкове розпізнавальне слово (≥5 літер) — щоб "freinage" (рекол 1.0) і
// "plaquettes avant" (рекол 0.5, "plaquette" розпізнавальне) проходили, а шум — ні.
export const CATEGORY_MIN_RECALL = 0.5;
const DISTINCTIVE_MIN_LEN = 5;

// Зіставляє залишкові keywords запиту з категорією. Повертає найкращу або null.
// Score = рекол по словах назви категорії; вимагає хоча б одне розпізнавальне слово,
// щоб уникнути збігів лише на коротких/загальних токенах. Чисто: lexicon передається явно.
export function matchCategory(keywords: string[], lexicon: CategoryEntry[]): CategoryMatch | null {
  const kw = new Set(
    keywords.flatMap(k => normalizeWords(k)).filter(w => w.length > 1 && !FR_STOPWORDS.has(w)),
  );
  if (kw.size === 0) return null;

  const kwArr = [...kw];
  const hasDistinctive = kwArr.some(w => w.length >= DISTINCTIVE_MIN_LEN);

  // ── Прохід 1: загальний батьківський запит ────────────────────────────────
  // Якщо ВСІ слова запиту містяться в назві БАТЬКІВСЬКОЇ категорії (має дітей),
  // клієнт шукає всю родину ("embrayage" → всі пієси зчеплення), а не вузький
  // підтип із найвищим реколом. Повертаємо parent + усіх дітей.
  // Якщо ж запит містить слово підтипу ("émetteur embrayage"), він НЕ є підмножиною
  // назви батька → пропускаємо сюди й беремо точний підтип у проході 2.
  if (hasDistinctive) {
    let parentBest: CategoryEntry | null = null;
    for (const cat of lexicon) {
      if (cat.childIds.length === 0 || cat.words.length === 0) continue;
      const set = new Set(cat.words);
      if (!kwArr.every(w => set.has(w))) continue;
      // найширший батько (найбільше дітей) при кількох кандидатах
      if (!parentBest || cat.childIds.length > parentBest.childIds.length) parentBest = cat;
    }
    if (parentBest) {
      return {
        categoryIds:  [parentBest.id, ...parentBest.childIds],
        slug:         parentBest.slug,
        matchedWords: parentBest.words.filter(w => kw.has(w)),
        score:        1,
      };
    }
  }

  // ── Прохід 2: найкращий підтип за реколом ─────────────────────────────────
  // Рекол по набору слів (скільки слів набору покрито keywords).
  const recallOf = (words: string[]): { recall: number; hits: string[] } => {
    if (words.length === 0) return { recall: 0, hits: [] };
    const hits = words.filter(w => kw.has(w));
    return { recall: hits.length / words.length, hits };
  };

  let best: CategoryEntry | null = null;
  let bestRecall = 0;
  let bestHits: string[] = [];
  for (const cat of lexicon) {
    // Рекол назви АБО синоніма (макс) — синонім не розбавляє рекол назви.
    const byName = recallOf(cat.words);
    const bySyn  = recallOf(cat.synWords);
    const { recall, hits } = byName.recall >= bySyn.recall ? byName : bySyn;
    if (hits.length === 0) continue;
    const distinctive = hits.some(w => w.length >= DISTINCTIVE_MIN_LEN);
    if (!distinctive || recall < CATEGORY_MIN_RECALL) continue;
    if (recall > bestRecall || (recall === bestRecall && hits.length > bestHits.length)) {
      best = cat; bestRecall = recall; bestHits = hits;
    }
  }
  if (!best) return null;

  return {
    categoryIds:  [best.id, ...best.childIds],
    slug:         best.slug,
    matchedWords: bestHits,
    score:        +bestRecall.toFixed(3),
  };
}
