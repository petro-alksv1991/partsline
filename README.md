# Partsline — Технічна документація

## 1. ПОТОЧНИЙ СТАН

| Функціональність | Головний файл | Статус |
|---|---|---|
| Пошук за номером (FR, hardcoded) | `lib/vis.ts → resolvePlateWithMeta()` | ✅ |
| VIS quota моніторинг (`lastClickCount`) — pino info у `resolvePlateWithMeta` | `lib/vis.ts` | ✅ |
| Пошук за VIN (17 символів) | `lib/vis.ts → resolveVin()` | ✅ |
| Cross-display номер ↔ VIN з відповіді VIS | `lib/vis.ts → VISVehicle.vin / .vrm` | ✅ |
| Каскадний пошук авто (Марка→Модель→Двигун) | `components/search/VehicleSearchForms.tsx` | ✅ |
| Стійкий контекст транспортного засобу (localStorage) | `context/VehicleContext.tsx` | ✅ |
| VehicleInfoCard — логотип марки, номер/VIN, технічні дані і мастило | `components/VehicleInfoCard.tsx` | ✅ |
| VehicleSearchWidget (іконна навігація + картка) | `components/search/VehicleSearchForms.tsx` | ✅ |
| Артикули TecDoc за kType: linkage `P`, лише OEM, сторінки по 1000, стеля 5000 | `lib/tecdoc.ts → getArticlesByVehicle()` | ✅ |
| Технічна картка автомобіля | `lib/tecdoc.ts → getVehicleDetails()` | ✅ |
| Сумісність у категорії: токен `crossCode` ∈ OEM точної марки авто. `sku` і `code` не читаються. 0 збігів — порожній список | `lib/matching/vehicle-oem.ts` + `app/api/category/products/route.ts` | ✅ |
| Фоновий збір набору OEM; новий kType скасовує попередній; кеш 30 днів (`vehicle-oem-p\|{kType}`) | `lib/matching/vehicle-oem-cache.ts` | ✅ |
| Старт збору з номера/VIN; каскад Марка→Модель→Двигун — з першого запиту категорії | `app/api/vehicles/resolve/route.ts` | ✅ |
| `pending`: сторінка категорії повторює запит кожні 2 с, поки набір не готовий | `components/category/CategoryProducts.tsx` | ✅ |
| Універсальні категорії (мастила, рідини, шини, кузов, деталінг) — без OEM-фільтра | `lib/matching/universal.ts` | ✅ |
| `DEFAULT_TECDOC_PARAMS` (FR/fr); `getArticles` з `includeOEMNumbers` | `lib/tecdoc.ts` | ✅ |
| `extractProductBrand()` — марка з заголовку товару | `app/api/category/products/route.ts` | ✅ |
| `/search` — активні товари, збіг title/code або `normalize_code(crossCode)`; точний `code` першим, далі назва A→Z; сторінка 20 | `app/search/page.tsx` + `lib/product-search.ts` | ✅ |
| `normalize()` зведено до SQL `normalize_code` (прибирає всю не-алфанумерику) + робастний strip марок у `getRefs` | `lib/oem-match.ts` | ✅ |
| Деталі авто з `TecdocVehicle`, без кешу в пам'яті; промах іде в TecDoc і записується | `lib/tecdoc.ts` + `lib/tecdoc-vehicle-store.ts` | ✅ |
| Кеш плак і VIN (`VehicleIdentifier`) — без терміну дії, 0 кредитів при cache HIT, запис без await | `app/api/vehicles/resolve/route.ts` + `prisma/schema.prisma` | ✅ |
| Mobile bottom sheet (сортування / фільтр / марка) | `components/category/CategoryProducts.tsx` | ✅ |
| Titre sous-catégorie sous VehicleSearchWidget (при `sub` встановленому) | `components/category/CategoryProducts.tsx` | ✅ |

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

# VIS — Vehicle Identification Service (ключ той самий, що TECDOC_API_KEY)
VIS_BASE_URL=https://vehicle-identification.tecalliance.services
VIS_MOCK=true          # у розробці не витрачає квоту VIS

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

### Флоу вибору транспортного засобу (головна + категорії)

```
Користувач відкриває сайт
        │
        ▼
VehicleSearchWidget (homepage / category pages)
  ├─ Tab PLATE → PlateSearch → GET /api/vehicles/resolve?type=plate&q=
  │             → VIS resolvePlate() → { kTypeNumber, carName, mfrName, vin }
  ├─ Tab VEH   → VehicleSearch (Марка→Модель→Двигун)
  │             → GET /api/vehicles/makes + models + engines → kTypeNumber
  ├─ Tab VIN   → VinSearch → GET /api/vehicles/resolve?type=vin&q=
  │             → TecDoc getVehiclesByVIN() → { kTypeNumber, carName, mfrName, vin }
  └─ Tab REF   → RefSearch — пошук артикула за номером або назвою
        │
        ▼
VehicleContext.setVehicle({ kTypeNumber, carName, mfrName, plate?, vin?, searchTab })
        │
        ▼
localStorage.setItem('partsline_vehicle', JSON.stringify(vehicle))
        │
        ▼
CategoryProducts читає selectedVehicle.kTypeNumber
  → GET /api/category/products?slug=X&sub=Y&ktype=N&page=N
  → OEM-фільтр crossCode, або без фільтра для універсальних категорій
```

### Флоу сумісності з авто (сторінка категорії)

Номер, VIN і каскад Марка→Модель→Двигун дають `kTypeNumber`. Сумісність рахується з OEM-номерів самого авто: тип артикула, його номер і вузол категорії TecDoc на рішення не впливають.

```
kTypeNumber у VehicleContext
        │
        ├─ номер або VIN → GET /api/vehicles/resolve
        │    одразу стартує збір OEM у фоні (readVehicleOemSet)
        │
        ▼
GET /api/category/products?slug=&sub=&ktype=&page=
        │
        ├─ універсальна категорія → увесь список, kType ігнорується
        │
        └─ readVehicleOemSet(kType)
             pending → { pending: true, products: [] }
                       клієнт повторює запит кожні 2 с
             error   → 502
             ready   → активні товари категорії в наявності,
                       чий токен crossCode є в наборі OEM
```

Каскад Марка→Модель→Двигун кеш не прогріває. Збір стартує з першого запиту категорії. Нуль збігів лишає список порожнім.

**Ключові файли:**

| Файл | Роль |
|---|---|
| `context/VehicleContext.tsx` | React Context + localStorage (`partsline_vehicle`) — стійкий вибір авто |
| `components/search/VehicleSearchForms.tsx` | PlateSearch, VehicleSearch, VinSearch, RefSearch, VehicleSearchWidget |
| `components/VehicleInfoCard.tsx` | V2-картка авто (білий/оранжевий), `naked` prop, CopyBadge, деталі |
| `lib/vis.ts` | `resolvePlateWithMeta()` + `resolveVin()` — номер/VIN → kTypeNumber + quota |
| `lib/tecdoc.ts` | TecDoc: артикули (OEM), деталі авто, марки, моделі, двигуни, VIN |
| `lib/matching/vehicle-oem.ts` | Точна марка, відсікання коротких номерів, збіг токена `crossCode` |
| `lib/matching/vehicle-oem-cache.ts` | Фоновий збір набору OEM, скасування, читання кешу |
| `lib/matching/universal.ts` | Категорії без OEM-фільтра |
| `lib/oem-match.ts` | `normalize`, `getRefs` — токени `crossCode` для збігу |
| `app/api/vehicles/resolve/route.ts` | GET — номер/VIN → kTypeNumber; для номера кеш VIS (TTL 30 днів) і старт збору OEM |
| `app/api/vehicles/details/route.ts` | GET `?ktype=N` → VehicleDetails (використовується VehicleInfoCard) |
| `app/api/vehicles/makes/route.ts` | GET — повний список марок TecDoc |
| `app/api/vehicles/models/route.ts` | GET `?mfrId=N` → список моделей (автопагінація) |
| `app/api/vehicles/engines/route.ts` | GET `?mfrId=N&modelId=M` → список двигунів |
| `app/api/category/products/route.ts` | GET `?slug=&sub=&ktype=&page=` → товари категорії; з kType — фільтр за набором OEM |
| `components/home/home-inner.tsx` | Головна сторінка — використовує VehicleSearchWidget |
| `components/category/CategoryProducts.tsx` | Сторінка категорії — VehicleSearchWidget + фільтрований список товарів |
| `app/search/page.tsx` | Глобальний пошук від 3 символів: title, code, `normalize_code(crossCode)`; точний code першим; сторінка 20 |

`POST /api/search/results` знято. Сумісність віддає `GET /api/category/products`.

**Структура відповіді GET /api/category/products:**

```typescript
{
  ok: true,
  pending?: boolean,   // true = набір OEM ще збирається, products порожній
  products: ProductDTO[],
  totalCount: number,
  totalPages: number,
  currentPage: number,
  filtered: true,
}
```

Помилка збору TecDoc — `502`. Поки `pending`, клієнт не показує порожню категорію як фінальний результат.

---

## 4. VIS — РОЗШИФРОВКА НОМЕРІВ ТА VIN

**Автентифікація VIS:** тільки `X-Api-Key` — `X-Provider` не потрібен (підтверджено sandbox).

```typescript
// lib/vis.ts
export async function resolvePlateWithMeta(plate: string, lang = 'fr'): Promise<{ vehicles: VISVehicle[]; visQuotaRemaining?: number }>
export async function resolvePlate(plate: string, lang = 'fr'): Promise<VISVehicle[]>  // делегує до resolvePlateWithMeta
export async function resolveVin(vin: string, lang = 'fr'): Promise<VISVehicle[]>
```

`resolvePlateWithMeta()` — основна функція: повертає список авто + залишок квоти VIS.
`resolvePlate()` залишається для зворотної сумісності — просто делегує і відкидає `visQuotaRemaining`.

### VIS quota — `lastClickCount`

VIS API повертає поле `lastClickCount` (з 2500 всього) у кожній відповіді.
`resolvePlateWithMeta()` логує його через pino і прокидає в API як `visQuotaRemaining`:

```typescript
// Автоматично — pino info при кожному реальному VIS-виклику
{ lastClickCount: 68 } "VIS quota remaining"

// resolvePlateWithMeta повертає visQuotaRemaining; маршрут resolve у JSON його не кладе
{ visQuotaRemaining: 68 }
```

> `VISVehicle` визначений у `lib/tecdoc.ts` і ре-експортується з `lib/vis.ts` — щоб уникнути циклічного імпорту.

### Cross-display номер ↔ VIN

Відповідь VIS `/api/v1/vrm/fr/{plate}` містить обидва поля у `vehicleInformation`:

```typescript
// Маппінг у lib/vis.ts
{
  kTypeNumber: entry.vehicleInformation.ktype,
  carName:     `${make} ${model}`,
  mfrName:     make,
  vin:         entry.vehicleInformation.vin  ?? undefined,  // VIN якщо відомий
  vrm:         entry.vehicleInformation.vrm  ?? undefined,  // реєстраційний номер
}
```

Обидва поля зберігаються в `SelectedVehicle` і відображаються у `VehicleInfoCard` як помаранчеві `CopyBadge`.

### resolvePlate — VIS `/api/v1/vrm/fr/{plate}`

Країна **hardcoded FR** — селектор країн видалено з інтерфейсу.

```typescript
// Сире поле VIS: ktype (нижній регістр!)
// В коді після маппінгу: kTypeNumber
{ kTypeNumber: entry.vehicleInformation.ktype, carName: `${make} ${model}`, mfrName: make }
```

> **Кредит VIS не витрачається, якщо номер є в кеші DB** — `resolvePlate()` не викликається.
> `VIS_MOCK=true` не викликає VIS. Відповідь mock все одно записується в `VehicleIdentifier`.
> Записи `VehicleIdentifier` не мають терміну дії і не очищуються.
> Гості (сайт + мобільний API разом) мають спільний ліміт `GUEST_VIS_DAILY_LIMIT` = 50 реальних викликів VIS
> за добу UTC (`lib/vehicle-search-quota.ts`, рядок `vis:guest` у `VehicleSearchQuota`). Кеш, VIN та українські номери його не витрачають.

### Кеш плак і VIN — `app/api/vehicles/resolve/route.ts`

Маршрут перевіряє `VehicleIdentifier` перед кожним викликом VIS (плака) або TecDoc (VIN):

```
Клієнт → GET /api/vehicles/resolve?type=plate&q=DR-860-EY
          │
          ▼
prisma.vehicleIdentifier.findUnique({ type_value: { type: "PLATE", value: "DR860EY" } })
          │
          ├─ ЗНАЙДЕНО
          │    └─ повернути { kTypeNumber, carName, mfrName, vin }   // 0 кредит VIS ✅
          │
          └─ НЕ ЗНАЙДЕНО
               │
               ▼
          resolvePlate(value)   // 1 кредит VIS   (для VIN — resolveVin, TecDoc)
               │
               ▼
          prisma.vehicleIdentifier.upsert(...)   // без await; рядок VIN лише коли шукали за VIN
               │
               ▼
          повернути { kTypeNumber, carName, mfrName, vin }
```

Нормалізація: плака — `normalizePlate` (`"DR-860-EY"` → `"DR860EY"`), VIN — без пробілів, верхній регістр.

Модель Prisma (`prisma/schema.prisma`):

```prisma
model VehicleIdentifier {
  id          Int      @id @default(autoincrement())
  type        VehicleIdentifierType   // PLATE | VIN
  value       String
  kTypeNumber Int
  carName     String
  mfrName     String
  vin         String?                 // лише для PLATE
  lookups     Int      @default(1)
  createdAt   DateTime @default(now())

  @@unique([type, value])
  @@index([kTypeNumber])
}
```

`/visquota` рахує лише рядки `type = PLATE`: тільки вони витрачають кредити VIS.

### resolveVin — TecDoc `getVehiclesByVIN`

VIS `/api/v1/vin/` повертає **403** на sandbox (endpoint non activé pour ce provider).
`resolveVin()` викликає `getVehiclesByVIN()` з `lib/tecdoc.ts` натомість:

```typescript
// lib/tecdoc.ts — структура підтверджена live-викликом
{
  getVehiclesByVIN: { provider, vin, lang: 'fr', linkageTargetCountry: 'fr' }
}
// Відповідь: data.matchingVehicles.array[].carId  → kTypeNumber
//            data.matchingVehicles.array[].carName → carName
//            data.matchingManufacturers.array[0].manuName → mfrName
```

Тест live `WDD2052091F179006` → `kType 108006 — MERCEDES-BENZ CLASSE C T-Model (S205)` ✅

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
export async function getArticlesByVehicle(params: {
  kTypeNumber: number;
  page?: number;      // за замовчуванням 1
  perPage?: number;   // за замовчуванням 1000
  signal?: AbortSignal;
}): Promise<TecDocArticlesResult>

{
  getArticles: {
    linkageTargetType: 'P',
    linkageTargetId: kTypeNumber,
    articleCountry: 'FR',
    lang: 'fr',
    provider: providerId,
    perPage: 1000,
    page,
    includeOEMNumbers: true,
  }
}
```

Відповідь артикула — лише `oemNumbers` (`articleNumber`, `brandName`). Зображення, generic і фільтр `assemblyGroupNodeIds` не запитуються.

Збір набору (§6) читає сторінки по 1000 до стелі 5000. Перша сторінка одна, решта паралельно. Якщо `total > perPage`, одна сторінка логує `WARN`. Неповний набір у кеш не пишеться. `searchArticlesByOem` і `getAssemblyGroupFacets` з клієнта зняті.

**`DEFAULT_TECDOC_PARAMS`:** `{ articleCountry: 'FR', lang: 'fr' }`. `provider` лишається з `TECDOC_PROVIDER_ID`.

### getVehicleDetails() — точний робочий формат

```typescript
{
  getLinkageTargets: {
    linkageTargetCountry: 'fr',            // обов'язково! без цього → 400 "Field country must be not null"
    lang: 'fr',
    provider: providerId,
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

## 6. OEM MATCHING — СУМІСНІСТЬ КАТЕГОРІЇ З АВТО

Товар показується, якщо один токен його `crossCode` є в наборі OEM цього kType. Набір збирається з артикулів самого авто. Тип артикула і номер артикула на рішення не впливають.

### Набір OEM

`readVehicleOemSet(kType)` у `lib/matching/vehicle-oem-cache.ts`:

1. `getVehicleDetails(kType)` → `mfrName`. Без марки набір не пишеться.
2. `getArticlesByVehicle`: сторінки по 1000, стеля 5000. Перша сторінка одна, решта паралельно.
3. У набір потрапляє OEM, чий `brandName` точно збігається з маркою (`AUDI` ≠ `VW` ≠ `VAG`).
4. Чисто числовий токен до 6 знаків відкидається.
5. Неповна відповідь TecDoc не кешується. Досягнення стелі логується, у кеш іде зрізаний набір.

Один збір активний. Новий kType скасовує попередній. Скасування не є помилкою і в UI не показується.

Дані авто зберігаються в `TecdocVehicle` (рядок на kType): `details` — результат `getVehicleDetails`, `oemNumbers` — OEM-набір. Кожна частина завантажується з TecDoc один раз (`detailsAt` / `oemAt` = null — ще не завантажена) і не має терміну дії. Номерний знак і VIN → kType кешуються у `VehicleIdentifier`.

### Збіг із товаром

`crossCodeMatches` бере токени `crossCode` (роздільники `,` `;` новий рядок), знімає префікс марки до двокрапки і нормалізує: верхній регістр, лише `A–Z` і `0–9` (`lib/oem-match.ts`). `sku` і `code` не читаються.

У фільтрі за авто лишаються активні товари з `quantityStock > 0` або `quantityStore > 0`.

### Універсальні категорії

`lib/matching/universal.ts`, `isUniversalCategory`. Перевіряються `slug` і `sub`. Мастила, очисники, рідини, шини, кузов і деталінг kType ігнорують.

---

## 8. КАСКАДНИЙ ПОШУК ЗА АВТОМОБІЛЕМ

Три послідовні API-роути, всі GET:

| Роут | Параметри | Тестовий curl |
|---|---|---|
| `GET /api/vehicles/makes` | — | `curl "http://localhost:3000/api/vehicles/makes"` |
| `GET /api/vehicles/models` | `?mfrId=74` | `curl "http://localhost:3000/api/vehicles/models?mfrId=74"` |
| `GET /api/vehicles/engines` | `?mfrId=74&modelId=5781` | `curl "http://localhost:3000/api/vehicles/engines?mfrId=74&modelId=5781"` |

Всі три виклики відбуваються всередині `VehicleSearch` компонента у `components/search/VehicleSearchForms.tsx`.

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

---

## 9. ОБМЕЖЕННЯ SANDBOX TECDOC

| Обмеження | Деталь | Що робити |
|---|---|---|
| Тільки 7–9 марок доступних | Оціночний акаунт TecAlliance | Потрібна повна підписка |
| VIS: `lastClickCount` у відповіді | Лог pino і запис у `VisQuotaSnapshot` | `VIS_MOCK=true` у розробці не викликає VIS |
| `getVehicleDetails()` → null | Неповні дані для деяких kType | Обгорнуто в try/catch — не критично |
| 0 OEM-збігів зі складом | У наборі OEM немає токена `crossCode` | Категорія порожня. Решта складу не показується |
| Сторінка артикулів | `perPage: 1000`, далі сторінки до стелі 5000 | Неповний набір у кеш OEM не пишеться |
| `linkageTargetCountry` відсутній → 400 | Поле обов'язкове у всіх getLinkageTargets | Завжди передавати `linkageTargetCountry: 'fr'` |
| VIS повертає kType 108006 для будь-якого номера | `VIS_MOCK=true` активний | `VIS_MOCK=false` для реального тестування |
| Sandbox марки: обмежений набір | Тільки sandbox-марки повертають артикули | Перевіряти актуальний список з TecAlliance |

---

## 10. СИНХРОНІЗАЦІЯ DB DIGITALOCEAN → DOCKER

```bash
# 1. Експорт з DigitalOcean (замінити DO_DB_URL на реальний рядок підключення)
psql "$DO_DB_URL" -c "\COPY \"Product\" TO '/tmp/products.csv' CSV HEADER"
psql "$DO_DB_URL" -c "\COPY \"Category\" TO '/tmp/categories.csv' CSV HEADER"
psql "$DO_DB_URL" -c "\COPY \"ProductImage\" TO '/tmp/images.csv' CSV HEADER"

# 2. Очистка та імпорт у локальний Docker
LOCAL="postgresql://partsline:partsline@localhost:5432/partsline"

psql "$LOCAL" -c "TRUNCATE \"ProductImage\", \"Product\", \"Category\" RESTART IDENTITY CASCADE"
psql "$LOCAL" -c "\COPY \"Category\" FROM '/tmp/categories.csv' CSV HEADER"
psql "$LOCAL" -c "\COPY \"Product\" FROM '/tmp/products.csv' CSV HEADER"
psql "$LOCAL" -c "\COPY \"ProductImage\" FROM '/tmp/images.csv' CSV HEADER"

# 3. Перевірка
psql "$LOCAL" -c "SELECT COUNT(*) FROM \"Product\" WHERE \"isActive\" = true"
```

> Зображення зберігаються в S3/MinIO — не в DB. Локально вони можуть не завантажуватись, це нормально.
> Порядок COPY має значення: спочатку Category (FK), потім Product, потім ProductImage.

---

## 11. ДЕПЛОЙ DIGITALOCEAN

Змінні, які потрібно додати або змінити відносно локального `.env`:

| Змінна | Продакшн значення | Примітка |
|---|---|---|
| `VIS_MOCK` | **`false`** | Обов'язково! В продакшні завжди false |
| `TECDOC_API_KEY` | продакшн-ключ | Після підписання повного договору |
| `TECDOC_PROVIDER_ID` | продакшн ID | Після підписання повного договору |
| `S3_ENDPOINT` | `https://...` (DO Spaces або AWS S3) | Замінити `localhost:9000` |
| `DATABASE_URL` | `postgres://...?sslmode=require` | SSL рядок підключення DigitalOcean |

> VIS та TecDoc Pegasus використовують один і той самий ключ API (`TECDOC_API_KEY`) та Provider ID (`TECDOC_PROVIDER_ID`) — окремих змінних для VIS не потрібно.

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
| ~~будь-який запит~~ | ~~`perPage: 1000` відхиляється~~ | `perPage=1000` приймається. Клієнт добирає сторінки до стелі 5000 артикулів |

---

## 13. ПЕРЕДАЧА РОБОТИ

> Поточний стан реалізації — дивись §1. Цей розділ: що зробити перед мержем і виходом у продакшн.

> **Детальні аудит-доки** (root cause, докази TecDoc, рішення по кожному correctif — structural-fp-fix,
> gate-universel-durabilite, audit-catalogue-final, pistes-1-2-3, full-qa-report×2 тощо) свідомо
> прибрані з дерева, але **збережені в історії git** (`git checkout <commit> -- docs/…` для перегляду).

**Гілка з інтеграцією:** `FreezyXV/partsline` → `feature/tecdoc-integration`

**Для мержу в основний репозиторій:**

1. Відкрити Pull Request: `FreezyXV/partsline:feature/tecdoc-integration` → `petro-alksv1991/partsline:main`
2. Передати змінні середовища з §11 (особливо продакшн-ключі TecAlliance)
3. Передати контакти TecAlliance (отримані при підписанні договору)
4. `VIS_MOCK=false` — обов'язково в продакшн-середовищі

**Що потрібно зробити перед виходом у продакшн:**
- Отримати продакшн-ключі TecAlliance (sandbox закінчується кінець червня 2026)
- Додати бейдж "TecAlliance TecDoc Inside" (договірне зобов'язання)
- Налаштувати змінні середовища на DigitalOcean (§11)

---

## 14. UX СТІЙКОГО ТРАНСПОРТНОГО ЗАСОБУ

### VehicleContext — `context/VehicleContext.tsx`

Централізований React Context з localStorage-персистентністю. `VehicleProvider` стоїть у `components/common/Providers.tsx`, його монтує `app/layout.tsx`.

```typescript
export type SearchTab = 'PLATE' | 'VEH' | 'VIN' | 'REF';

export interface SelectedVehicle {
  kTypeNumber: number;
  carName:     string;
  mfrName:     string;
  plate?:      string;     // реєстраційний номер (якщо знайдено через PLATE)
  vin?:        string;     // VIN (якщо знайдено через VIN або cross-display з VIS)
  searchTab?:  SearchTab;  // який таб використовувався для пошуку
}
```

**localStorage ключ:** `partsline_vehicle`

**Гідрація при монті** — захист від застарілих даних:
```typescript
const isValid =
  parsed &&
  typeof parsed.kTypeNumber === 'number' &&
  parsed.kTypeNumber > 0 &&
  !(parsed.plate && !parsed.vin);  // очистити якщо є plate без vin (стара схема)
```

**API:**
- `setVehicle(vehicle)` — зберегти авто в state + localStorage
- `clearVehicle()` — видалити з state + localStorage
- `selectedVehicle` — поточне авто або `null`

### VehicleInfoCard — `components/VehicleInfoCard.tsx`

Картка з логотипом марки, помаранчевими `CopyBadge` номера і VIN (`#FF6B00`).

**Props:**
```typescript
interface VehicleInfoCardProps {
  naked?: boolean;  // true — без зовнішньої рамки (вбудовано у VehicleSearchWidget)
}
```

**Структура картки:**
- Завжди видно: логотип, назва авто, `CopyBadge` номера/VIN, кнопка **Changer de véhicule** (`clearVehicle()`)
- **Afficher les détails** / **Masquer les détails** (`expanded=false` за замовчуванням): марка, модель, моторизація, кузов, циліндри, клапани, потужність, об'єм, пальне, привід, роки, код мотора, мастило, в'язкість, kType TecDoc

Деталі й `fluidSpecs` завантажуються через `GET /api/vehicles/details?ktype=N`.

### VehicleSearchWidget — `components/search/VehicleSearchForms.tsx`

Автономний компонент: використовує `useVehicle()` внутрішньо, не потребує зовнішніх пропсів.

**Розміщення:** головна сторінка (`home-inner.tsx`) і кожна сторінка категорії (`CategoryProducts.tsx`).

**Логіка відображення:** авто вибрано — лише `VehicleInfoCard naked`, без вкладок. Авто не вибрано — `IconNav` і форма активної вкладки.

**Порядок вкладок і іконки (з `/public/images/`):**

| Позиція | Key | Мітка | Файл іконки |
|---|---|---|---|
| 1 | `PLATE` | Par Plaque | `plaque.jpeg` |
| 2 | `VEH` | Par Véhicule | `voiture.png` |
| 3 | `VIN` | Par VIN | `vin.png` |
| 4 | `REF` | Par Référence | `pieces-de-voiture-2.png` |

**Поведінка вкладок** (поки авто не вибрано):
- Клік на вкладку змінює форму. Активна вкладка — помаранчевий текст і підкреслення
- Пошук знайшов авто → `setVehicle({ ...vehicle, searchTab: currentTab })`, далі показується лише картка
- **Changer de véhicule** → `clearVehicle()`, повернення до вкладок

**Зовнішній вигляд:**
- Без авто: `border rounded-2xl` → IconNav → форма пошуку
- З авто: `border rounded-2xl` → `VehicleInfoCard naked`

### CategoryProducts — `components/category/CategoryProducts.tsx`

Client component. Будує URL `GET /api/category/products?slug=X&sub=Y&ktype=N&page=N` при кожній зміні `selectedVehicle.kTypeNumber`.

**Особливості:**
- `VehicleSearchWidget` вбудований вгорі — користувач може змінити авто прямо зі сторінки категорії
- Поки відповідь `pending`, список не замінюється порожнім: запит повторюється кожні 2 с
- При вибраному авто — текст "— compatibles avec votre véhicule"
- Нуль збігів за авто: "Aucun article compatible avec ce véhicule en stock."
- При виборі підкатегорії (`sub` встановлений) — заголовок `<h2>` відображається між `VehicleSearchWidget` та списком товарів; ім'я береться з `subcategories.find(s => s.slug === sub)?.name`
- Універсальні категорії з `lib/matching/universal.ts` не фільтруються за kType
