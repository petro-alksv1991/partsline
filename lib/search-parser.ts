// Парсер пошукових запитів — витягує (brand, oemRef, keywords) із довільного рядка.
// Дозволяє комбіновані запити: "bosch filtre à air", "NRF A0032309011" тощо.
// Чисті функції, тестуються без DB. Список марок завантажується через loadBrandSet().

import logger from './logger';

// ── Типи ────────────────────────────────────────────────────────────────────

export interface ParsedQuery {
  brand:    string | null;   // канонічна назва (ВЕЛИКІ ЛІТЕРИ, напр. "BOSCH")
  oemRef:   string | null;   // нормалізований код (без роздільників, напр. "A6510903152")
  keywords: string[];        // залишкові текстові токени (рядки ≥3 символів, без чисел)
  raw:      string;          // оригінальний запит без змін
}

// ── Псевдоніми марок ─────────────────────────────────────────────────────────

// Маппінг виявленого токена на канонічну назву в заголовках продуктів.
//
// BILSTEIN → FEBI
//   У каталозі "BILSTEIN" зустрічається лише як частина "FEBI BILSTEIN".
//   Самостійних продуктів BILSTEIN (амортизатори ThyssenKrupp) немає.
//   Псевдонім → FEBI гарантує, що умова ILIKE '%FEBI%' покриває всі FEBI BILSTEIN.
//
// HENGST → HENGST FILTER
//   Усі продукти HENGST мають "HENGST FILTER" у заголовку. Повна форма — точніший збіг.
export const BRAND_ALIASES: Record<string, string> = {
  'BILSTEIN':     'FEBI',
  'HENGST':       'HENGST FILTER',
};

// ── Позиційні правила ─────────────────────────────────────────────────────────

// Марки, розпізнавані ТІЛЬКИ на початку або в кінці запиту.
// Ці токени занадто короткі або поширені — виявлення в середині фрази дає хибні спрацьовування.
//
//   "ina roulement"          → brand=INA  (позиція 0 = ОК)
//   "roulement de trans ina" → brand=null (позиція 3/5 = неоднозначна → ігнор)
//   "ate frein"              → brand=ATE  (позиція 0 = ОК)
//   "filtre ate huile"       → brand=null (позиція 1/2 = середина = ігнор)
export const POSITIONAL_BRANDS = new Set<string>([
  'INA', 'ATE', 'ABE', 'WAGNER',
  'NK', 'ZF',   // 2 символи: занадто короткі для середини фрази
]);

// ── Хелпери ──────────────────────────────────────────────────────────────────

// Нормалізація OEM-токена в парсері запиту: прибирає пробіли/дефіси/крапки + uppercase.
// "651 090 31 52" → "6510903152". Роль відмінна від normalize (oem-match, прибирає ВСЕ) —
// тут зберігаємо інші символи, бо порівнюємо токени запиту, а не склад crossCode.
function normalizeRef(t: string): string {
  return t.replace(/[\s\-\.]/g, '').toUpperCase();
}

// Токен "схожий на OEM", якщо він виглядає як код, а не описовий текст:
//   - містить цифру (напр. "651", "A0032309011")
//   - АБО одна літера (OEM-префікс: "A" у "A 651 090 31 52")
function isOemishToken(t: string): boolean {
  return /\d/.test(t) || /^[A-Za-z]$/.test(t);
}

// ── Основна функція ───────────────────────────────────────────────────────────

// Парсить довільний запит у (brand, oemRef, keywords).
//
//   raw      — сирий рядок від користувача
//   brandSet — Set відомих марок (завантажується з DB через loadBrandSet())
//
// Поведінка:
//   - Марка шукається токен за токеном (перша знайдена виграє).
//   - OEM-реф визначається за довжиною + наявністю цифр,
//     або об'єднанням суміжних числових токенів.
//   - Залишкові токени (≥3 символів, без чисел) стають keywords.
export function parseQuery(raw: string, brandSet: Set<string>): ParsedQuery {
  const trimmed = raw.trim();
  const tokens  = trimmed.split(/\s+/).filter(t => t.length > 0);
  const n       = tokens.length;

  // ── 1. Визначення марки ───────────────────────────────────────────────────
  let brand:    string | null = null;
  let brandIdx: number        = -1;

  for (let i = 0; i < n; i++) {
    const upper = tokens[i].toUpperCase();
    if (!brandSet.has(upper)) continue;

    if (POSITIONAL_BRANDS.has(upper)) {
      // Позиційна марка приймається якщо:
      //   - перший або останній токен запиту, АБО
      //   - короткий запит (≤3 токени): навмисне і точне використання, не описова фраза
      // У середині запиту з 4+ слів → обробляється як залишковий токен.
      if (i === 0 || i === n - 1 || n <= 3) {
        brand    = upper;
        brandIdx = i;
        break;
      }
      continue; // неоднозначна позиція в довгій фразі → ігнорувати
    }

    brand    = upper;
    brandIdx = i;
    break;
  }

  // Застосувати псевдонім — замінює виявлений токен на канонічну назву заголовка.
  if (brand !== null && brand in BRAND_ALIASES) {
    brand = BRAND_ALIASES[brand];
  }

  // ── 2. Залишкові токени (без марки) ──────────────────────────────────────
  const rest = tokens.filter((_, i) => i !== brandIdx);

  // ── 3. Визначення OEM-реф ─────────────────────────────────────────────────
  let oemRef:     string | null   = null;
  const oemIdxs:  Set<number>     = new Set();

  // Стратегія A: одиничний достатньо довгий токен (≥5 символів stripped) + цифра
  for (let i = 0; i < rest.length; i++) {
    const stripped = normalizeRef(rest[i]);
    if (stripped.length >= 5 && /\d/.test(stripped)) {
      oemRef = stripped;
      oemIdxs.add(i);
      break;
    }
  }

  // Стратегія B: об'єднати суміжні OEM-подібні токени (напр. "651 090 31 52")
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

  // ── 4. Keywords: залишкові описові токени ─────────────────────────────────
  const keywords = rest
    .filter((_, i) => !oemIdxs.has(i))
    .map(t => t.toLowerCase())
    .filter(t => t.length >= 3 && !/^[\d\-\.]+$/.test(t));

  return { brand, oemRef, keywords, raw: trimmed };
}

// ── Динамічне завантаження з DB ───────────────────────────────────────────────

let _brandCache: Set<string> | null = null;

// Завантажує список марок із ключів crossCode в DB.
// Результат кешується в пам'яті на весь час роботи процесу.
//
// Критерії включення:
//   - Ключ crossCode — один токен (без пробілів і ком)
//   - 3–20 символів, щонайменше 2 букви підряд, не починається з цифри
//   - ≥10 входжень (уникає рідкісних або пошкоджених міток)
//   - Виключити OEM-марки авто (VW, MERCEDES, BMW…) — не є постачальниками запчастин
//   - Виключити загальні слова (FILTER, BLUE, CLEAN, PARTS…)
export async function loadBrandSet(): Promise<Set<string>> {
  if (_brandCache) return _brandCache;

  const { prisma } = await import('./prisma');

  // OEM-марки авто — зустрічаються в crossCode як мітки OEM-реф, а не як aftermarket-постачальники
  const OEM_VEHICLE = new Set([
    'VOLKSWAGEN', 'MERCEDES', 'BMW', 'AUDI', 'SKODA', 'SEAT',
    'OPEL', 'VAUXHALL', 'PEUGEOT', 'FIAT', 'VOLVO', 'NISSAN',
    'TOYOTA', 'HONDA', 'PORSCHE', 'MITSUBISHI', 'CITROEN', 'SUZUKI',
    'MAZDA', 'HYUNDAI', 'CHEVROLET', 'DACIA', 'LANCIA', 'CHRYSLER',
    'DODGE', 'JEEP', 'GMC', 'SUBARU', 'LEXUS', 'SAAB', 'LADA',
    'OEMPARTS', 'AMAZON', 'GENERAL', 'FORD',
  ]);

  // Занадто загальні токени — не можна надійно ідентифікувати як марку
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

      // Одне слово без пробілів і ком — парсер порівнює один токен за раз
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

// Очищає кеш (тести / примусове перезавантаження)
export function clearBrandCache(): void {
  _brandCache = null;
}
