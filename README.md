# Partsline — Технічна документація

> Останнє оновлення: червень 2026 — повна інтеграція TecDoc

---

## 1. ПОТОЧНИЙ СТАН

| Функціональність | Головний файл | Статус |
|---|---|---|
| Пошук за номером (FR/PL/UA/DE/ES/IT) | `lib/vis.ts → resolvePlate()` | ✅ |
| Пошук за VIN (17 символів) | `lib/vis.ts → resolveVin()` | ✅ |
| Каскадний пошук авто (Марка→Модель→Двигун) | `components/home/home-inner.tsx` | ✅ |
| Артикули TecDoc за kTypeNumber | `lib/tecdoc.ts → getArticlesByVehicle()` | ✅ |
| Технічна картка автомобіля | `lib/tecdoc.ts → getVehicleDetails()` | ✅ |
| Подвійна бічна панель (склад DB + каталог TecDoc) | `app/search/results/page.tsx` | ✅ |
| 360+ маппінгів TecDoc → категорії DB | `lib/tecdoc-category-map.ts` | ✅ |
| Cross-matching OEM зі складом | `app/api/search/results/route.ts` | ✅ |

---

## 2. ШВИДКИЙ СТАРТ

**Передумови:** Docker, Node.js 18+

```bash
docker-compose up -d
npm install
npx prisma migrate dev
npm run dev
# → http://localhost:3000
```

```env
# TecDoc Pegasus 3.0
TECDOC_API_KEY=your_key
TECDOC_PROVIDER_ID=your_provider_id
TECDOC_BASE_URL=https://webservice.tecalliance.services/pegasus-3-0

# VIS — Vehicle Identification Service
VIS_BASE_URL=https://vehicle-identification.tecalliance.services
VIS_API_KEY=your_vis_key
VIS_PROVIDER_ID=your_vis_provider_id
VIS_MOCK=true          # завжди true в розробці — економить квоту (100 кліків всього)

# Database
DATABASE_URL=postgresql://partsline:partsline@localhost:5432/partsline

# S3 / MinIO (локально — MinIO через docker-compose)
S3_BUCKET=partsline
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY=minioadmin
S3_SECRET_KEY=minioadmin
S3_REGION=us-east-1

# Auth
NEXTAUTH_SECRET=any_random_string
NEXTAUTH_URL=http://localhost:3000
```

Перший запуск MinIO: зайти на `http://localhost:9001` → створити бакет `partsline`.

> Обмеження sandbox та квоти — читати §9 перед налагодженням.

---

## 3. АРХІТЕКТУРА — ЗАГАЛЬНИЙ ФЛОУ

```
Користувач вводить номер / VIN / ktype
        │
        ▼
POST /api/search/results  { type, q }
        │
        ├─ type=plate → lib/vis.ts resolvePlate() → kTypeNumber
        ├─ type=vin   → lib/vis.ts resolveVin()   → kTypeNumber
        └─ type=ktype → parseInt(q)               → kTypeNumber
                │
                ▼
        Promise.all([
          getArticlesByVehicle(kTypeNumber)      → catalogResults
          getAssemblyGroupFacets(kTypeNumber)    → assemblyGroups (дерево категорій)
          getVehicleDetails(kTypeNumber)         → vehicle details (non-fatal, null on error)
        ])
                │
                ▼
        Prisma.product.findMany({ isActive, qty > 0 })
                │
                ▼
        OEM cross-match → stockResults
                │
                ▼
        JSON → sessionStorage → router.push(/search/results?type=...&key=...)
                │
                ▼
        app/search/results/page.tsx
          читає sessionStorage (швидкий шлях) або повторний API-запит (fallback)
          DualSidebar + картки товарів
```

**Ключові файли:**

| Файл | Роль |
|---|---|
| `lib/vis.ts` | resolvePlate() + resolveVin() — номер/VIN → kTypeNumber |
| `lib/tecdoc.ts` | Всі TecDoc запити: артикули, деталі авто, марки, моделі, двигуни |
| `lib/tecdoc-category-map.ts` | TECDOC_TO_DB_CATEGORY, DB_PARENT_CATEGORIES, DB_CATEGORY_NAMES |
| `app/api/search/results/route.ts` | Уніфікований POST endpoint — plate/VIN/ktype |
| `app/api/vehicles/makes/route.ts` | GET ?q=search → список марок TecDoc |
| `app/api/vehicles/models/route.ts` | GET ?mfrId=N → список моделей (автопагінація) |
| `app/api/vehicles/engines/route.ts` | GET ?mfrId=N&modelId=M → список двигунів |
| `app/search/plate/page.tsx` | Редирект → /search/results (старий URL збережено) |
| `app/search/results/page.tsx` | Сторінка результатів — подвійна бічна панель; VehicleInfoBlock показує всі поля VehicleDetails |
| `components/home/home-inner.tsx` | PlateSearch + VinSearch + VehicleSearch (каскад) |

**Патерн sessionStorage:** всі три компоненти пошуку (PlateSearch, VinSearch, VehicleSearch) використовують спільний хелпер `navigateToResults()` з `home-inner.tsx`:

```typescript
function navigateToResults(router, type, q, data) {
  const storageKey = `search_${Date.now()}`;
  sessionStorage.setItem(storageKey, JSON.stringify(data));
  router.push(`/search/results?type=${type}&q=${encodeURIComponent(q)}&key=${encodeURIComponent(storageKey)}`);
}
```

Сторінка результатів читає ключ з URL, гідрується миттєво без другого API-запиту, потім видаляє ключ. Якщо ключ не знайдено (закладка, пряме посилання) — робить повторний API-запит.

**URL-параметри сторінки результатів:**

| Параметр | Значення | Опис |
|---|---|---|
| `type` | `plate` \| `vin` \| `ktype` | Метод пошуку |
| `q` | string | Значення (номер, VIN, або kTypeNumber) |
| `key` | string | Ключ sessionStorage для миттєвої гідрації |

**Структура відповіді POST /api/search/results:**

```typescript
{
  ok: true,
  kTypeNumber: number,
  allVehicles: VISVehicle[],          // всі збіги VIS (може бути > 1 для одного номера)
  vehicle: {
    carName: string,
    mfrName: string,
    details: VehicleDetails | null,   // null якщо TecDoc не повернув дані
  },
  assemblyGroups: AssemblyGroup[],    // дерево категорій TecDoc (413 вузлів для Mercedes)
  totalFromTecDoc: number,
  catalogResults: CatalogArticle[],  // артикули поточної сторінки/фільтра (спрощений тип без oemNumbers)
  stockResults: StockProduct[],      // товари на складі з categoryId
}
```

---

## 4. VIS — РОЗШИФРОВКА НОМЕРІВ ТА VIN

**Автентифікація VIS:** тільки `X-Api-Key` — `X-Provider` не потрібен (підтверджено sandbox).

```typescript
// lib/vis.ts
export async function resolvePlate(plate: string, lang = 'fr'): Promise<VISVehicle[]>
export async function resolveVin(vin: string, lang = 'fr'): Promise<VISVehicle[]>
```

> **`VISVehicle` визначений у `lib/tecdoc.ts`** і ре-експортується з `lib/vis.ts` — щоб уникнути циклічного імпорту між двома файлами.

### resolvePlate — VIS `/api/v1/vrm/fr/{plate}`

Маппінг поля з сирої відповіді:
```typescript
// Сире поле VIS: ktype (нижній регістр!)
// В коді після маппінгу: kTypeNumber
{ kTypeNumber: entry.vehicleInformation.ktype, carName: `${make} ${model}`, mfrName: make }
```

### resolveVin — TecDoc `getVehiclesByVIN`

VIS `/api/v1/vin/` повертає **403** на sandbox (endpoint non activé pour ce provider).
`resolveVin()` appelle donc `getVehiclesByVIN()` de `lib/tecdoc.ts` à la place :

```typescript
// lib/tecdoc.ts — structure réelle confirmée par appel live
{
  getVehiclesByVIN: { provider, vin, lang: 'fr', linkageTargetCountry: 'fr' }
}
// Réponse: data.matchingVehicles.array[].carId  → kTypeNumber
//          data.matchingVehicles.array[].carName → carName
//          data.matchingManufacturers.array[0].manuName → mfrName
```

Test live `WDD2052091F179006` → `kType 108006 — MERCEDES-BENZ CLASSE C T-Model (S205)` ✅

**Mock-режим** (`VIS_MOCK=true`) — повертає DEFAULT_MOCK для будь-якого номера чи VIN:

| kType | Автомобіль | Причина вибору |
|---|---|---|
| 108006 | MERCEDES-BENZ C (S205) | повертає повні OEM-номери — найкращий для тестів |

Три реальних тестових номери для `resolvePlate` (перевірено проти VIS API):

| Номер | kType | Автомобіль |
|---|---|---|
| `AA-229-TQ` | 23486 | RENAULT TWINGO II (CN0_) |
| `DR-860-EY` | 108006 | MERCEDES-BENZ C (S205) |
| `DB-925-NC` | 32161 | MERCEDES-BENZ E (W212) |

**Обробка помилок:**
- Timeout 8s на всіх VIS і TecDoc викликах → `VISError` / `TecDocError` зі `statusCode: 504`
- HTTP 404 → `VISError` зі `statusCode: 404`
- VIN валідація: `/^[A-HJ-NPR-Z0-9]{17}$/` (символи I, O, Q виключені згідно ISO 3779)

---

## 5. TECDOC — ОТРИМАННЯ АРТИКУЛІВ

### getArticlesByVehicle()

```typescript
// Endpoint: POST /services/TecdocToCatDLB.jsonEndpoint
{
  getArticles: {
    linkageTargetType: 'P',          // P = легкові + LCV + мотоцикли
    linkageTargetIds: [kTypeNumber],
    articleCountry: 'FR',
    lang: 'fr',
    provider: providerId,
    assemblyGroupNodeIds: nodeId,    // опціонально — фільтр категорії TecDoc
    perPage: 50,
    page: 1,
  }
}
```

### getAssemblyGroupFacets()

Повертає дерево категорій (413 вузлів для Mercedes C). Для бічної панелі "À commander".
Обгорнуто в `.catch(() => [])` — деякі kType дають 400 у sandbox.

### getVehicleDetails() — точний робочий формат

```typescript
{
  getLinkageTargets: {
    linkageTargetCountry: 'fr',            // обов'язково! без цього → 400 "Field country must be not null"
    lang: 'fr',
    provider: providerId,
    linkageTargetType: 'P',
    linkageTargetIds: { type: 'P', id: kTypeNumber },  // об'єкт, НЕ масив
    includeAllFacets: true,
  }
}
```

Обгорнуто в `try/catch` — повертає `null` при будь-якій помилці.

**Інтерфейс VehicleDetails:**

```typescript
interface VehicleDetails {
  mfrName: string;
  vehicleModelSeriesName: string;
  description: string;             // e.g. "C 200 CDI (204.001)"
  constructionIntervalFrom: string;
  constructionIntervalTo: string;
  powerKw: number;
  powerHp: number;
  cylinderCapacityCcm: number;
  cylinderCapacityLiter: number;
  cylinders: number;
  valves: number | null;
  fuelType: string;
  engineType: string;
  bodyStyle: string;               // нормалізовано через normalizeBodyStyle() → французькі мітки
  driveType: string;
  engineCode: string;
}
```

**normalizeBodyStyle() — маппінг TecDoc назв на французькі мітки:**

```typescript
const BODY_STYLE_MAP: Record<string, string> = {
  'T-Model':     'Break',      'Combi':       'Break',       'Estate':   'Break',
  'Saloon':      'Berline',    'Sedan':        'Berline',
  'Hatchback':   'Hayon',
  'Coupe':       'Coupé',      'Coupé':        'Coupé',
  'Cabriolet':   'Cabriolet',  'Convertible': 'Cabriolet',
  'SUV':         'SUV',        'Crossover':   'SUV',
  'MPV':         'Monospace',
  'Van':         'Utilitaire',
  'Pickup':      'Pick-up',
};
```

### Маппінг полів TecDoc → інтерфейс

| TecDoc (сире поле) | Інтерфейс | Де використовується |
|---|---|---|
| `beginYearMonth` | `constructionIntervalFrom` | деталі авто, список двигунів |
| `endYearMonth` | `constructionIntervalTo` | деталі авто, список двигунів |
| `kiloWattsFrom` | `powerKw` | деталі авто, список двигунів |
| `horsePowerFrom` | `powerHp` | деталі авто, список двигунів |
| `capacityCC` | `cylinderCapacityCcm` | деталі авто, список двигунів |
| `linkageTargetId` | `vehicleModelSeriesId` / kType | моделі, двигуни |
| `description` | `vehicleModelSeriesName` / назва двигуна | моделі, двигуни |

---

## 6. OEM MATCHING — ЗІСТАВЛЕННЯ ЗІ СКЛАДОМ

```typescript
const normalize = (ref: string) => ref.replace(/[\s\-]/g, '').toUpperCase();

// 1. Побудова set з усіх номерів TecDoc
const oemSet = new Set<string>();
for (const article of tecDocArticles) {
  oemSet.add(normalize(article.articleNumber));
  for (const oe of article.oemNumbers) oemSet.add(normalize(oe.articleNumber));
}

// 2. Завантаження всіх активних товарів зі складу
const allStock = await prisma.product.findMany({
  where: { isActive: true, OR: [{ quantityStore: { gt: 0 } }, { quantityStock: { gt: 0 } }] },
  select: { id: true, sku: true, code: true, crossCode: true, categoryId: true, ... },
});

// 3. Зіставлення за sku, code, crossCode
function matchesOem(product: StockRow, oemSet: Set<string>): boolean {
  const refs = [product.sku, product.code].filter(Boolean) as string[];

  if (product.crossCode) {
    // crossCode може мати префікс "BOSCH: 0261210170, NGK: 5678"
    const crossRefs = product.crossCode
      .split(/[,\r\n]+/)
      .map(r => r.replace(/^[A-Z][A-Z\s\.\+\-]*:\s*/, '').trim())
      .filter(Boolean);
    refs.push(...crossRefs);
  }

  return refs.some(r => oemSet.has(normalize(r)));
}

const stockResults = allStock.filter(p => matchesOem(p, oemSet));
```

**Fallback:** якщо `stockResults.length === 0` → повернути весь активний склад. Нормально для sandbox — TecDoc не завжди повертає OEM-номери для всіх марок. В продакшні з повним доступом TecDoc OEM-збіги будуть точними, fallback не спрацює. Ознака fallback у логах:

```typescript
if (matchedStock.length === 0) {
  log.warn({ kTypeNumber }, 'OEM match: 0 results — fallback to full stock');
}
```

> **Увага — регістр назв таблиць Prisma:** назви таблиць чутливі до регістру.
> Правильно: `"Product"`, `"Category"`, `"ProductImage"`.
> Модель `Image` у schema.prisma відповідає таблиці `ProductImage` — перевіряйте `schema.prisma` перед написанням COPY-команд.

---

## 7. ПОДВІЙНА ФІЛЬТРАЦІЯ КАТЕГОРІЙ

Дві незалежні системи залежно від активної вкладки — не змішуються, не перезаписують одна одну.

### Система 1 — вкладка "En stock": DB categoryId, клієнтська фільтрація

```typescript
// Вибір батьківської категорії → фільтрувати parent + всі діти
activeDbCategoryIds = [parentId, ...childIds]
displayedStock = baseStockResults.filter(p => activeDbCategoryIds.includes(p.categoryId))
// baseStockResults завантажується ОДИН РАЗ при першому запиті і ніколи не перезаписується
```

Вибір дочірньої → `activeDbCategoryIds = [childId]`. API-виклик не робиться.

### Система 2 — вкладка "À commander": assemblyGroupNodeId TecDoc, API-виклик

Клік на вузол TecDoc → `POST /api/search/results` з `assemblyGroupNodeId`.
`baseStockResults` залишається незмінним.

### Зелені бейджи в бічній панелі каталогу

```
Filtre à huile  [4 en stock]  ← клік перемикає на "En stock" з фільтром categoryId=39
```

Логіка: `TECDOC_TO_DB_CATEGORY[assemblyGroupName]` → dbCatId → `baseStockResults.filter(p => p.categoryId === dbCatId).length`

### Компоненти бічної панелі

**StockSidebar** (вкладка "En stock"):
- Джерело: `DB_PARENT_CATEGORIES`
- Показує тільки батьків з `dbStockCounts[parent.id] > 0`
- Клік на батьківський → фільтрувати parent + всі діти (без API-виклику)
- Клік на дочірній → фільтрувати тільки цей дочірній

**CatalogSidebar** (вкладка "À commander"):
- Джерело: `assemblyGroups` TecDoc, згруповані через `buildTecDocGrouped()`
- За замовчуванням показує 10 груп, кнопка "Voir N catégories supplémentaires"
- Клік на вузол → `POST /api/search/results` з `assemblyGroupNodeId`
- Зелений бейдж `X en stock` на дочірніх, що маппуються на DB-категорію з наявністю > 0

**Мобільний нижній лист:**
- Тригер: кнопка "Filtrer" (тільки `md:hidden`)
- Оверлей: `fixed inset-0 bg-black/40` — клік поза закриває
- Той самий `DualSidebar` відображається в нижньому листі та в десктопному `<aside>`

### Архітектура стану (app/search/results/page.tsx)

```typescript
// TecDoc (каталог) — вкладка "À commander"
activeTecDocNodeId: number | null       // вибраний вузол TecDoc
expandedTecDocGroups: Set<string>       // розгорнуті назви груп

// DB (склад) — вкладка "En stock"
activeDbParentId: number | null         // вибрана батьківська категорія DB
activeDbChildId: number | null          // вибрана дочірня (null = всі діти)
expandedDbGroups: Set<number>           // розгорнуті ID батьків

// Похідні
activeDbCategoryIds: number[]           // parent + children для фільтра
displayedStock: StockProduct[]          // baseStockResults відфільтрований
dbStockCounts: Record<number, number>   // кількість товарів по categoryId
cachedTotal: number                     // загальна кількість артикулів TecDoc (встановлюється один раз)
```

`cachedTotal` встановлюється ОДИН РАЗ при першому завантаженні сторінки. `totalFromTecDoc` у відповіді API перезаписується при фільтрації категорій (наприклад 1095 → 243 при виборі "Freinage"). `cachedTotal` НІКОЛИ не перезаписується — завдяки цьому кнопка "Toutes catégories" завжди показує загальну кількість 1095, а не відфільтровану.

### Як додати новий маппінг категорій

1. Знайдіть точну назву TecDoc у `assemblyGroups` JSON з відповіді API
2. `SELECT id FROM "Category" WHERE name ILIKE '%ключове слово%'` (psql або Prisma Studio)
3. Додати рядок у `lib/tecdoc-category-map.ts` → `TECDOC_TO_DB_CATEGORY`
4. Більше нічого не змінювати — маппінг суто клієнтський

### DB_PARENT_CATEGORIES (14 батьків)

```typescript
{ id: 35,  name: "Filtration",            childIds: [36, 37, 38, 39, 103, 67, 68] },
{ id: 48,  name: "Freinage",              childIds: [49, 50, 51, 52, 53, 97] },
{ id: 56,  name: "Courroie & Refroid.",   childIds: [57, 58, 59, 60, 61, 85, 96] },
{ id: 62,  name: "Embrayage & BV",        childIds: [63, 64, 65, 66] },
{ id: 70,  name: "Essieu / Transmission", childIds: [71, 78, 79, 94, 114] },
{ id: 72,  name: "Suspension",            childIds: [73, 74, 75, 76, 77, 91] },
{ id: 115, name: "Amortissement",         childIds: [116, 117, 118, 119] },
{ id: 80,  name: "Climatisation",         childIds: [81, 83, 84] },
{ id: 86,  name: "Électricité",           childIds: [87, 88, 89, 92] },
{ id: 90,  name: "Moteur",                childIds: [93, 95, 102, 110, 111, 112, 120, 121, 124, 125, 126] },
{ id: 40,  name: "Lubrifiants",           childIds: [41, 42, 43, 44, 45, 46, 47, 127, 128, 129] },
{ id: 98,  name: "Essuie-glaces",         childIds: [99, 100, 101] },
{ id: 104, name: "Carrosserie",           childIds: [105, 106, 107] },
{ id: 122, name: "Pneus & Jantes",        childIds: [123] },
```

---

## 8. КАСКАДНИЙ ПОШУК ЗА АВТОМОБІЛЕМ

Три послідовні API-роути, всі GET:

| Роут | Параметри | Тестовий curl |
|---|---|---|
| `GET /api/vehicles/makes` | `?q=mercedes` | `curl "http://localhost:3000/api/vehicles/makes?q=mer"` |
| `GET /api/vehicles/models` | `?mfrId=74` | `curl "http://localhost:3000/api/vehicles/models?mfrId=74"` |
| `GET /api/vehicles/engines` | `?mfrId=74&modelId=5781` | `curl "http://localhost:3000/api/vehicles/engines?mfrId=74&modelId=5781"` |

### getMakes()

`mfrFacets` у відповіді TecDoc — **не масив**, а об'єкт:

```typescript
// НЕПРАВИЛЬНО:  raw.mfrFacets.map(...)
// ПРАВИЛЬНО:
const counts = (raw.mfrFacets as { total: number; counts: unknown[] })?.counts ?? [];
```

### getModelSeries()

TecDoc обмежує `perPage` максимум 100. Mercedes має 306 моделей (4 сторінки). Функція автоматично пагінує:

```typescript
const fetchPage = (page: number) =>
  tecDocPost('/services/TecdocToCatDLB.jsonEndpoint', {
    getLinkageTargets: {
      linkageTargetCountry: 'fr', lang: 'fr', provider: providerId,
      linkageTargetType: 'S', mfrIds: mfrId, perPage: 100, page,
    },
  });

const first = await fetchPage(1);
const total = first.total ?? 0;
const allItems = [...(first.linkageTargets ?? [])];

if (total > 100) {
  const pages = Math.ceil(total / 100);
  const rest = await Promise.all(
    Array.from({ length: pages - 1 }, (_, i) => fetchPage(i + 2))
  );
  for (const p of rest) allItems.push(...(p.linkageTargets ?? []));
}
```

**Критичне: поля у відповіді TecDoc не такі, як можна очікувати:**

| Хибне припущення | Реальне поле TecDoc | Наслідок помилки |
|---|---|---|
| `t.vehicleModelSeriesId` | `t.linkageTargetId` | `undefined` → `NaN` → dropdown двигунів завжди задизейблений |
| `t.vehicleModelSeriesName` | `t.description` | порожній список моделей |

### getEngines()

Поля ті самі, що в §5 (таблиця маппінгу). Сортування після отримання:

```typescript
const FUEL_ORDER: Record<string, number> = { 'Diesel': 0, 'Essence': 1, 'Hybride': 2 };

engines.sort((a, b) => {
  const fa = FUEL_ORDER[a.engineType] ?? 3;
  const fb = FUEL_ORDER[b.engineType] ?? 3;
  return fa !== fb ? fa - fb : a.powerKw - b.powerKw;
});
```

Dropdown у компоненті згрупований за пальним через `<optgroup>`:

```tsx
{['Diesel', 'Essence', 'Hybride', 'Électrique', 'Autre'].map(fuelGroup => {
  const group = engines.filter(e => /* відповідний fuel match */);
  if (group.length === 0) return null;
  return (
    <optgroup key={fuelGroup} label={`── ${fuelGroup} ──`}>
      {group.map(e => (
        <option key={e.kTypeNumber} value={e.kTypeNumber}>
          {e.description} {e.powerKw}kW {e.cylinderCapacityCcm}cm³
          ({e.constructionIntervalFrom} → {e.constructionIntervalTo})
        </option>
      ))}
    </optgroup>
  );
})}
```

### Стан VehicleSearch компонента

```typescript
// components/home/home-inner.tsx
const [makes, setMakes] = useState<TecDocMake[]>([]);
const [modelSeries, setModelSeries] = useState<TecDocModelSeries[]>([]);
const [engines, setEngines] = useState<TecDocEngine[]>([]);

const [selectedMfrId, setSelectedMfrId] = useState<number | null>(null);
const [selectedModelSeriesId, setSelectedModelSeriesId] = useState<number | null>(null);
const [selectedKType, setSelectedKType] = useState<number | null>(null);

// Dropdown двигунів активний тільки якщо selectedModelSeriesId > 0 (не NaN, не null)
// disabled={!selectedModelSeriesId || loadingEngines}
```

### Submit після вибору двигуна

```typescript
// components/home/home-inner.tsx
const res = await fetch('/api/search/results', {
  method: 'POST',
  body: JSON.stringify({ type: 'ktype', q: String(selectedKType) }),
});
if (!res.ok || !data.ok) { setError(data.error); return; }
navigateToResults(router, 'ktype', String(selectedKType), data);
```

---

## 9. ОБМЕЖЕННЯ SANDBOX TECDOC

| Обмеження | Деталь | Що робити |
|---|---|---|
| Тільки 7–9 марок доступних | Оціночний акаунт TecAlliance | Потрібна повна підписка |
| VIS: 100 кліків всього | Закінчується кінець червня 2026 | `VIS_MOCK=true` в розробці — завжди |
| `getVehicleDetails()` → null | Неповні дані sandbox для деяких kType | Обгорнуто в try/catch — не критично |
| `getAssemblyGroupFacets()` → 400 | Scope акаунта provider для деяких kType | Обгорнуто в `.catch(() => [])` |
| 0 OEM-збігів зі складом | TecDoc sandbox не завжди повертає oemNumbers | Fallback: повернути весь склад — норма |
| `perPage` > 100 → 400 | Hard-cap на стороні TecDoc | Завжди `perPage: 100` макс, пагінувати вручну |
| `linkageTargetCountry` відсутній → 400 | Поле обов'язкове у всіх getLinkageTargets | Завжди передавати `linkageTargetCountry: 'fr'` |
| VIS повертає kType 108006 для будь-якого номера | `VIS_MOCK=true` активний | `VIS_MOCK=false` для реального тестування |
| Sandbox марки: обмежений набір | Тільки sandbox-марки повертають артикули | Перевіряти актуальний список з TecAlliance |

---

## 10. СИНХРОНІЗАЦІЯ DB DIGITALOCEAN → DOCKER

```bash
# 1. Експорт з DigitalOcean (замінити DO_DB_URL на реальний рядок підключення)
psql "$DO_DB_URL" -c "\COPY \"Product\" TO '/tmp/products.csv' CSV HEADER"
psql "$DO_DB_URL" -c "\COPY \"Category\" TO '/tmp/categories.csv' CSV HEADER"
psql "$DO_DB_URL" -c "\COPY \"Image\" TO '/tmp/images.csv' CSV HEADER"

# 2. Очистка та імпорт у локальний Docker
LOCAL="postgresql://partsline:partsline@localhost:5432/partsline"

psql "$LOCAL" -c "TRUNCATE \"Image\", \"Product\", \"Category\" RESTART IDENTITY CASCADE"
psql "$LOCAL" -c "\COPY \"Category\" FROM '/tmp/categories.csv' CSV HEADER"
psql "$LOCAL" -c "\COPY \"Product\" FROM '/tmp/products.csv' CSV HEADER"
psql "$LOCAL" -c "\COPY \"Image\" FROM '/tmp/images.csv' CSV HEADER"

# 3. Перевірка
psql "$LOCAL" -c "SELECT COUNT(*) FROM \"Product\" WHERE \"isActive\" = true"
```

> Зображення зберігаються в S3/MinIO — не в DB. Локально вони можуть не завантажуватись, це нормально.
> Порядок COPY має значення: спочатку Category (FK), потім Product, потім Image.

---

## 11. ДЕПЛОЙ DIGITALOCEAN

Змінні, які потрібно додати або змінити відносно локального `.env`:

| Змінна | Продакшн значення | Примітка |
|---|---|---|
| `VIS_MOCK` | **`false`** | Обов'язково! В продакшні завжди false |
| `VIS_API_KEY` | продакшн-ключ VIS | Отримати від TecAlliance |
| `VIS_PROVIDER_ID` | продакшн ID | Отримати від TecAlliance |
| `TECDOC_API_KEY` | продакшн-ключ | Після підписання повного договору |
| `TECDOC_PROVIDER_ID` | продакшн ID | Після підписання повного договору |
| `S3_ENDPOINT` | `https://...` (DO Spaces або AWS S3) | Замінити `localhost:9000` |
| `DATABASE_URL` | `postgres://...?sslmode=require` | SSL рядок підключення DigitalOcean |

Всі інші (`NEXTAUTH_*`, `S3_BUCKET`, `S3_REGION`) — без змін у структурі, тільки значення.

---

## 12. ВІДОМІ ОСОБЛИВОСТІ API

Всі наступні помилки були виявлені через логування сирих відповідей TecDoc.
Читати перед тим, як щось налагоджувати.

| Функція | Хибне припущення | Реальна поведінка TecDoc |
|---|---|---|
| `getMakes()` | `raw.mfrFacets` = масив | `raw.mfrFacets` = `{ total, counts: [] }` — читати `.counts` |
| `getModelSeries()` | поле `vehicleModelSeriesId` існує | не існує → `undefined` → `NaN` → використовувати `linkageTargetId` |
| `getModelSeries()` | поле `vehicleModelSeriesName` існує | не існує → використовувати `description` |
| `getEngines()` | `constructionIntervalFrom` / `To` | Реальні поля: `beginYearMonth` / `endYearMonth` |
| `getEngines()` | `powerKw`, `powerHp`, `cylinderCapacityCcm` | Реальні поля: `kiloWattsFrom`, `horsePowerFrom`, `capacityCC` |
| `getVehicleDetails()` | `linkageTargetIds: [{ linkageTargetId, type }]` | Правильно: `linkageTargetIds: { type: 'P', id: N }` (об'єкт, не масив) |
| всі `getLinkageTargets` | поле `lgeTargetCountry` (typo) | Правильна назва: `linkageTargetCountry` — typo → 400 "Field country must be not null" |
| будь-який запит | `perPage: 1000` | Hard-cap 100 → 400 "Field perPage must be > 0 and <= 100" |

---

## 13. ПЕРЕДАЧА РОБОТИ — PULL REQUEST

**Гілка з інтеграцією:** `FreezyXV/partsline` → `feature/tecdoc-integration`

**Для мержу в основний репозиторій:**

1. Відкрити Pull Request: `FreezyXV/partsline:feature/tecdoc-integration` → `petro-alksv1991/partsline:main`
2. Передати змінні середовища з §11 (особливо продакшн-ключі TecAlliance)
3. Передати контакти TecAlliance (отримані при підписанні договору)
4. `VIS_MOCK=false` — обов'язково в продакшн-середовищі

**Що готово і працює зараз:**
- Пошук за номером / VIN → результати TecDoc + склад DB ✅
- Каскадний пошук (Марка → Модель → Двигун) ✅
- Подвійна бічна панель з фільтрацією категорій ✅
- OEM cross-matching зі складом ✅
- Технічна картка автомобіля ✅

**Що потрібно зробити перед виходом у продакшн:**
- Отримати продакшн-ключі TecAlliance (sandbox закінчується кінець червня 2026)
- Додати бейдж "TecAlliance TecDoc Inside" (договірне зобов'язання)
- Налаштувати змінні середовища на DigitalOcean (§11)

