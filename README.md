# Partsline — Технічна документація

## 1. ПОТОЧНИЙ СТАН

| Функціональність | Головний файл | Статус |
|---|---|---|
| Пошук за номером (FR, hardcoded) | `lib/vis.ts → resolvePlateWithMeta()` | ✅ |
| VIS quota моніторинг (`lastClickCount`) — pino info + поле `visQuotaRemaining` у відповіді API | `lib/vis.ts` + `app/api/search/results/route.ts` | ✅ |
| Пошук за VIN (17 символів) | `lib/vis.ts → resolveVin()` | ✅ |
| Cross-display номер ↔ VIN з відповіді VIS | `lib/vis.ts → VISVehicle.vin / .vrm` | ✅ |
| Каскадний пошук авто (Марка→Модель→Двигун) | `components/search/VehicleSearchForms.tsx` | ✅ |
| Стійкий контекст транспортного засобу (localStorage) | `context/VehicleContext.tsx` | ✅ |
| VehicleInfoCard V2 (білий фон, оранжева рамка) | `components/VehicleInfoCard.tsx` | ✅ |
| VehicleSearchWidget (іконна навігація + картка) | `components/search/VehicleSearchForms.tsx` | ✅ |
| Артикули TecDoc за kTypeNumber | `lib/tecdoc.ts → getArticlesByVehicle()` | ✅ |
| Технічна картка автомобіля | `lib/tecdoc.ts → getVehicleDetails()` | ✅ |
| Подвійна бічна панель (склад DB + каталог TecDoc) | `app/search/results/page.tsx` | ✅ |
| 360+ маппінгів TecDoc → категорії DB | `lib/tecdoc-category-map.ts` | ✅ |
| Cross-matching OEM зі складом + scored sort (-1/0/1/2) | `app/api/search/results/route.ts` + `lib/oem-match.ts` | ✅ |
| MATCHING_V2 + SENSIBLE_V2 — лінк-первинний P∪M, STRICT `GENERIC_IDS` (17 катег.), belt+chain, `/matching-health` | `lib/matching/*` (див. §6sexies) | ✅ (в проді) |
| Отримання всіх артикулів категорії одним викликом (perPage=1000) | `lib/tecdoc.ts → getArticlesByVehicle()` | ✅ |
| OEM text search fallback за кодом двигуна | `lib/tecdoc.ts → searchArticlesByOem()` | ✅ |
| Моніторинг хибного TecDoc linkage (OEM↔двигун mismatch) | `app/api/search/results/route.ts` | ✅ |
| Універсальні категорії (без OEM-фільтру) | `app/api/search/results/route.ts` + `app/api/category/products/route.ts` | ✅ |
| Фільтрація товарів категорії за ktype | `app/api/category/products/route.ts` | ✅ |
| Fallback при 0 OEM-збігах у категорії | `app/api/category/products/route.ts` | ✅ |
| `resolveNodeIds` — slug→nodeId, гел 89 SLUG_NODEID_OVERRIDE + 13 SLUG_SYNONYMS (5 шарів) | `lib/category-match.ts` | ✅ |
| Динамічний fallback по сегменту (`resolveNodeIdsDynamic`) — figé=0 + сток DB>0 → реальне дерево véhicule + лог `NODEID_FALLBACK` | `lib/category-match.ts` + `app/api/category/products/route.ts` | ✅ |
| `inferLinkageTargetType` — реальний тип véhicule (subLinkageTargetType: Sprinter→'L', Golf→'V'), кеш per-process | `lib/tecdoc.ts` | ✅ |
| `DEFAULT_TECDOC_PARAMS` (FR/fr) + `fields:'oem'/'full'` — payload ×8 менший на route категорії | `lib/tecdoc.ts` | ✅ |
| Фікс imageUrl (imageURL400 замість docURL) — зображення TecDoc у `/search` | `lib/tecdoc.ts → mapRawArticles()` | ✅ |
| `ProductKtypeOverride` — ручні корекції сумісності vehicle↔product (compatible/incompatible) | `prisma/schema.prisma` + `scripts/seed-ktype-overrides.ts` | ✅ |
| **УНІВЕРСАЛЬНИЙ гейт анти-хибнопозитивів** (`LINKAGE_PROOF_GATE`) — будь-який продукт, збіг лише через ≤2 OE-réfs + запобіжник `sharePartType` + живий linkage-check | `app/api/category/products/route.ts` + `lib/tecdoc.ts → countArticleVehicleLinkage()` | ✅ |
| Кеш linkage 24h (productId,kType) — амортизує повторні live-виклики гейта | `lib/linkage-cache.ts` | ✅ |
| `ProductRiskFlag` — 19 системних multi-fit polluters (аудит; трасування, не умова активації гейта) | `prisma/schema.prisma` + `scripts/identify-fp-risk-products.ts` | ✅ |
| Розв'язувач за якістю марки (PDS > CDS) — tie-breaker за рівного score, ніколи не включає/виключає | `app/api/category/products/route.ts` + `lib/tecdoc-brand-status.json` | ✅ |
| Універсальні консумативи (lubrifiants-moteurs, nettoyant-frein, adblue, nettoyant-plastique) — доказ type='U' через дерево TecDoc | `lib/category-match.ts → UNIVERSAL_CATEGORIES` | ✅ |
| Категорія `tambour-de-frein` (node 100033) + перекатегоризація FEBI 183929 | `lib/category-match.ts` + `scripts/migrate-tambour-de-frein.ts` | ✅ |
| Пошуковий парсер brand+OEM+keywords — комбіновані запити | `lib/search-parser.ts` | ✅ |
| Псевдоніми марок (BILSTEIN→FEBI, HENGST→HENGST FILTER) + позиційні правила | `lib/search-parser.ts` | ✅ |
| Міграція Shafer — 3400 продуктів перекатегоризовано | `scripts/migrate-shafer.ts` | ✅ |
| `extractProductBrand()` — витягування марки з заголовку (Pattern 1 + Pattern 2) | `app/api/category/products/route.ts` | ✅ |
| `/search` — 1 запит Prisma (findMany без ліміту), scoring in-memory на всіх результатах, пагінація 20/сторінку, реальний totalCount | `app/search/page.tsx` | ✅ |
| Нечіткий fallback pg_trgm (word_similarity ≥0.5, тільки якщо точний < 3, з десакцентуванням) | `lib/fuzzy-search.ts` + `app/search/page.tsx` | ✅ |
| `normalize()` зведено до SQL `normalize_code` (прибирає всю не-алфанумерику) + робастний strip марок у `getRefs` | `lib/oem-match.ts` | ✅ |
| Cache `Map` в пам'яті для `getVehicleDetails` + `getAssemblyGroupFacets` | `lib/tecdoc.ts` | ✅ |
| Кеш VIS plaques (`VehicleLookupCache`) — TTL 30 днів, 0 кредитів при cache HIT, запис без await | `app/api/vehicles/resolve/route.ts` + `prisma/schema.prisma` | ✅ |
| Mobile bottom sheet (сортування / фільтр / марка) | `components/category/CategoryProducts.tsx` + `app/search/results/page.tsx` | ✅ |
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

### Флоу вибору транспортного засобу (головна + категорії)

```
Користувач відкриває сайт
        │
        ▼
VehicleSearchWidget (homepage / category pages)
  ├─ Tab PLATE → PlateSearch → POST /api/vehicles/resolve { type:'plate', q }
  │             → VIS resolvePlate() → { kTypeNumber, carName, mfrName, plate, vin }
  ├─ Tab VEH   → VehicleSearch (Марка→Модель→Двигун)
  │             → GET /api/vehicles/makes + models + engines → kTypeNumber
  ├─ Tab VIN   → VinSearch → POST /api/vehicles/resolve { type:'vin', q }
  │             → TecDoc getVehiclesByVIN() → { kTypeNumber, carName, mfrName, vin }
  └─ Tab REF   → (пошук за референцією — окремий флоу)
        │
        ▼
VehicleContext.setVehicle({ kTypeNumber, carName, mfrName, plate?, vin?, searchTab })
        │
        ▼
localStorage.setItem('partsline_vehicle', JSON.stringify(vehicle))
        │
        ▼
CategoryProducts читає selectedVehicle.kTypeNumber
  → GET /api/category/products?slug=X&ktype=N&page=N
  → OEM-фільтрація (або bypass для universal categories)
```

### Флоу пошуку артикулів (сторінка результатів)

```
POST /api/search/results { type, q }
  ├─ type=plate → VIS resolvePlateWithMeta() → { kTypeNumber, visQuotaRemaining }
  ├─ type=vin   → TecDoc getVehiclesByVIN() → kTypeNumber
  └─ type=ktype → parseInt(q)
        │
        ▼
Promise.all([
  getArticlesByVehicle(kTypeNumber)      → catalogResults
  getAssemblyGroupFacets(kTypeNumber)    → assemblyGroups
  getVehicleDetails(kTypeNumber)         → vehicle.details
])
        │
        ▼
Prisma.product.findMany({ isActive, qty > 0 })
  → matchAndScoreOemSet() — scored OEM cross-match (-1/0/1/2)
  → OEM fallback via searchArticlesByOem() якщо 0 збігів
  → sort DESC за score → stockResults
        │
        ▼
JSON → app/search/results/page.tsx
  DualSidebar (StockSidebar + CatalogSidebar) + картки товарів
```

**Ключові файли:**

| Файл | Роль |
|---|---|
| `context/VehicleContext.tsx` | React Context + localStorage (`partsline_vehicle`) — стійкий вибір авто |
| `components/search/VehicleSearchForms.tsx` | PlateSearch, VehicleSearch, VinSearch, RefSearch, VehicleSearchWidget |
| `components/VehicleInfoCard.tsx` | V2-картка авто (білий/оранжевий), `naked` prop, CopyBadge, деталі |
| `lib/vis.ts` | `resolvePlateWithMeta()` + `resolveVin()` — номер/VIN → kTypeNumber + quota |
| `lib/tecdoc.ts` | Всі TecDoc запити: артикули, деталі авто, марки, моделі, двигуни, OEM search |
| `lib/oem-match.ts` | `buildOemSet`, `matchAndScoreOemSet`, `scoreArticleOemMatch`, `ENGINE_FAMILIES` |
| `lib/tecdoc-category-map.ts` | TECDOC_TO_DB_CATEGORY, DB_PARENT_CATEGORIES, DB_CATEGORY_NAMES |
| `app/api/vehicles/resolve/route.ts` | GET — розшифровка номера/VIN → kTypeNumber; для type=plate: перевірка `VehicleLookupCache` перед викликом VIS (TTL 30 днів) |
| `app/api/vehicles/details/route.ts` | GET `?ktype=N` → VehicleDetails (використовується VehicleInfoCard) |
| `app/api/vehicles/makes/route.ts` | GET `?q=search` → список марок TecDoc |
| `app/api/vehicles/models/route.ts` | GET `?mfrId=N` → список моделей (автопагінація) |
| `app/api/vehicles/engines/route.ts` | GET `?mfrId=N&modelId=M` → список двигунів |
| `app/api/category/products/route.ts` | GET `?slug=X&ktype=N&page=N` → товари категорії з OEM-фільтром |
| `app/api/search/results/route.ts` | POST — уніфікований пошук plate/VIN/ktype |
| `app/search/results/page.tsx` | Сторінка результатів — подвійна бічна панель |
| `components/home/home-inner.tsx` | Головна сторінка — використовує VehicleSearchWidget |
| `components/category/CategoryProducts.tsx` | Сторінка категорії — VehicleSearchWidget + фільтрований список товарів |
| `app/search/page.tsx` | Глобальний пошук — 1 запит `findMany` (без ліміту), scoring in-memory на всіх результатах (exact=6 / startsWith=4 / brand ALL-CAPS в титулі +2 / brand у crossCode →2 / contains=1), мульти-слівний пошук (AND між токенами), пагінація `SEARCH_PAGE_SIZE=20` |

**Структура відповіді POST /api/search/results:**

```typescript
{
  ok: true,
  kTypeNumber: number,
  allVehicles: VISVehicle[],
  vehicle: {
    carName: string,
    mfrName: string,
    vin?: string,
    details: VehicleDetails | null,
  },
  assemblyGroups: AssemblyGroup[],
  totalFromTecDoc: number,
  catalogResults: CatalogArticle[],
  stockResults: StockProduct[],    // universal + OEM-matched specific, sorted by score DESC
  visQuotaRemaining?: number,      // lastClickCount VIS (тільки при type=plate, VIS_MOCK=false)
}
```

**Структура відповіді GET /api/category/products:**

```typescript
{
  ok: true,
  products: ProductDTO[],
  totalCount: number,
  totalPages: number,
  currentPage: number,
  filtered: boolean,   // false = OEM-збігів 0 → показані всі товари категорії (fallback)
}
```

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

// В тілі відповіді POST /api/search/results (тільки VIS_MOCK=false)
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

> **Кредит VIS НЕ витрачається, якщо результат є в кеші DB** — `resolvePlate()` не викликається.
> `VIS_MOCK=true` в розробці → кеш ніколи не наповнюється (mock не робить реального виклику VIS).

### Кеш VIS plaques — `app/api/vehicles/resolve/route.ts`

Для `type=plate` маршрут перевіряє `VehicleLookupCache` перед кожним викликом VIS:

```
Клієнт → GET /api/vehicles/resolve?type=plate&q=DR-860-EY
          │
          ▼
prisma.vehicleLookupCache.findUnique({ plate: "DR860EY" })   // ~2-5ms, @unique index
          │
          ├─ ЗНАЙДЕНО і вік < 30 днів
          │    └─ повернути { kTypeNumber, carName, mfrName, vin }   // 0 кредит VIS ✅
          │
          └─ НЕ ЗНАЙДЕНО або застарілий
               │
               ▼
          resolvePlate(normalizedPlate)   // 1 кредит VIS
               │
               ▼
          prisma.vehicleLookupCache.upsert(...)   // без await — не блокує відповідь
               │
               ▼
          повернути { kTypeNumber, carName, mfrName, vin }
```

```typescript
// Нормалізація перед записом/пошуком в кеші
const normalizedPlate = q.replace(/[\s\-]/g, '').toUpperCase(); // "DR-860-EY" → "DR860EY"
```

Модель Prisma (`prisma/schema.prisma`):

```prisma
model VehicleLookupCache {
  id          Int      @id @default(autoincrement())
  plate       String   @unique
  kTypeNumber Int
  carName     String
  mfrName     String
  vin         String?
  createdAt   DateTime @default(now())

  @@index([plate])
  @@index([createdAt])
}
```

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
{
  getArticles: {
    linkageTargetType: 'P',          // P = легкові + LCV + мотоцикли
    linkageTargetId: kTypeNumber,
    articleCountry: 'FR',
    lang: 'fr',
    provider: providerId,
    assemblyGroupNodeIds: nodeId,    // опціонально — фільтр категорії TecDoc
    perPage: 1000,                   // один виклик = весь набір артикулів
    page: 1,
  }
}
```

**Один виклик, perPage=1000:** TecDoc повертає весь набір артикулів категорії за один запит (підтверджено емпірично: perPage=400 → 363 артикули в одному виклику ~330мс; 660 → ~460мс). Це гарантує, що `oemSet` містить усі cross-ref — без цього OEM-збіги зі складом можуть бути пропущені. **Старий механізм `FULL_FETCH_LIMIT`/мультисторінкового `Promise.all` (≤200) видалено** — більше не потрібен з розширеним доступом prod.

**`DEFAULT_TECDOC_PARAMS` (DRY ринку):** `{ articleCountry: 'FR', lang: 'fr' }` — один центральний об'єкт, spread у всіх викликах getArticles-форми. `provider` лишається з env (`TECDOC_PROVIDER_ID`), не в константі.

**`fields: 'oem' | 'full'` (мінімізація payload):** `includeAll:true` роздувало відповідь ~8× (227КБ). Адитивні флаги: `'oem'` → `includeOEMNumbers` (≈28КБ, лише для `buildOemSet`, route категорії); `'full'` (за замовч.) → `+includeGenericArticles +includeImages` (картки артикулів `/search`).

**`linkageTargetType` інферований:** `inferLinkageTargetType(kType)` читає `subLinkageTargetType` з `getLinkageTargets` (Sprinter→'L', Golf→'V'), кеш per-process. Для фіксованого `linkageTargetId` результат ідентичний у 'P'/'L'/'V' — точний тип для логування + крайових випадків.

**Фікс imageUrl:** `mapRawArticles` читав `images[0].docURL` (не існує) → `imageUrl` завжди undefined. Виправлено на `imageURL400 ?? imageURL200 ?? imageURL800` — зображення TecDoc показуються в `/search`.

Якщо `total > perPage` (екстремальна категорія, >1000 артикулів) — лог `WARN` із частковим набором. Жодного тихого відсікання.

### searchArticlesByOem()

OEM text search (searchType=1) — fallback коли vehicle linkage не покриває всі cross-ref:

```typescript
export async function searchArticlesByOem(
  oemNumber: string,
  options?: { kTypeNumber?, assemblyGroupNodeIds?, lang?, articleCountry?, perPage? }
): Promise<TecDocArticle[]>
```

Використовується в `route.ts` коли після повного fetch TecDoc + OEM matching зі складом дає 0 збігів, але відомий числовий код двигуна (наприклад "651" для OM651). Дивись §6.

### getAssemblyGroupFacets()

Повертає дерево категорій (413 вузлів для Mercedes C). Для бічної панелі "À commander".
Обгорнуто в `.catch(() => [])` — деякі kType дають 400 у sandbox.

**Конформність Pegasus 3.0 §8.3:** це НЕ окремий метод API — це `getArticles` + `assemblyGroupFacetOptions` (`perPage:0` → лише дерево). `assemblyGroupType` інферований через `assemblyGroupTypeFor(linkageTargetType)` ('B' вантажівки → 'B', решта → 'P'), не hardcoded.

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
  subLinkageTargetType: LinkageTargetType;  // реальний тип véhicule: 'V'/'L'/'B'… (точніше за агрегат 'P')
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

Уся логіка зіставлення і скорингу знаходиться в `lib/oem-match.ts`.

```typescript
// Нормалізація — видалення пробілів та дефісів, upper case
const normalize = (ref: string) => ref.replace(/[\s\-]/g, '').toUpperCase();

// buildOemSet — будує Set з articleNumber + oemNumbers усіх TecDoc артикулів
const oemSet = buildOemSet(tecDocArticles);

// matchAndScoreOemSet — перевіряє product.sku / .code / .crossCode проти oemSet
// повертає числовий score замість boolean
matchAndScoreOemSet(product, oemSet, enginePrefix)
// -1 → немає збігу
//  0 → збіг, але OEM вказує на несумісний двигун (напр. A642xxx для OM651)
//  1 → збіг, двигун нейтральний (артикул без специфічного коду двигуна)
//  2 → збіг, OEM підтверджує правильний двигун (містить enginePrefix)
```

`crossCode` може містити брендові префікси (`"BOSCH: 0261..., NGK: 5678"`) — вони видаляються перед порівнянням через `replace(/^[A-Z][A-Z\s\.\+\-]*:\s*/, '')`.

### ENGINE_FAMILIES — родини двигунів Mercedes

```typescript
// lib/oem-match.ts
export const ENGINE_FAMILIES: Record<string, string[]> = {
  '651': ['651'],  // OM651 — дизель 2.2
  '642': ['642'],  // OM642 — дизель 3.0
  '271': ['271'],  // M271  — бензин 1.8
  '272': ['272'],  // M272  — бензин V6
};
```

`enginePrefix` витягується з `vehicleDetails.engineCode` регексом `/\d{3}/` ("OM 651.955" → "651").
Якщо OEM-номер містить код іншої родини (напр. "642" для авто з OM651) → score=0. **score=0 НЕ виключає** — продукт показується В КІНЦІ списку (депріоритезація). Остаточна поведінка: Patrik підтвердив, що TecAlliance не звіряє OEM поштучно на боці постачальника, тож такий декалаж структурний (FEBI 108288 = реальний linkage на 119579 попри код "642").

### Повний флоу зіставлення в route.ts

```
1. buildOemSet(tecDocArticles) → oemSet

2. enginePrefix ← vehicleDetails.engineCode.match(/\d{3}/)?.[0]

3. Моніторинг mismatch: якщо жоден TecDoc артикул не містить enginePrefix у своїх
   OEM-номерах → pino warn (можливий хибний linkage TecDoc, напр. A642 для OM651 kType)

4. engineFamilyOems ← до 10 OEM з oemSet, що містять enginePrefix
   (використовуються як "насіння" для fallback)

5. scored = allStocked
     .filter(non-universal)
     .map(p => ({ p, score: matchAndScoreOemSet(p, oemSet, enginePrefix) }))
     .filter(x => x.score >= 0)   // відкинути -1

6. Якщо scored.length === 0 і engineFamilyOems не порожній → OEM fallback:
     a. searchArticlesByOem(engineFamilyOems[0], { kTypeNumber, assemblyGroupNodeIds })
     b. buildOemSet(fallbackArticles) → додати нові OEM в існуючий oemSet
     c. перерахувати scored з розширеним oemSet

7. scored.sort((a, b) => b.score - a.score)  // engine-confirmed першими

8. stockResults = [...universalStock, ...scored.map(toStockProduct)]
   (якщо scored порожній після fallback → весь non-universal склад)
```

### Універсальні категорії — bypass OEM-фільтру

Категорії незалежні від авто (мастила, щітки, кузов) завжди повертають повний склад:

```typescript
const UNIVERSAL_CATEGORY_IDS = new Set([
  40, 41, 42, 43, 44, 45, 46, 47, 127, 128, 129,  // Lubrifiants
  98, 99, 100, 101,                                  // Essuie-glaces
  104, 105, 106, 107,                                // Carrosserie
]);
```

**`app/api/category/products/route.ts`:**

```typescript
// lib/category-match.ts — централізовано, імпортується route.ts
const UNIVERSAL_CATEGORIES = [
  'lubrifiants',
  'nettoyant-et-absorbant',
  'pneus-jantes-et-accessoires',
  // + консумативи (аудит 2026-06-30, доказ type='U' через дерево TecDoc):
  'lubrifiants-moteurs',
  'nettoyant-frein',
  'adblue',
  'nettoyant-plastique',
  // 'climatisation' видалено — компресор/конденсор специфічні для авто
];

// Якщо slug або sub у списку → ktype ігнорується
const isUniversal = UNIVERSAL_CATEGORIES.includes(slug) ||
  (sub ? UNIVERSAL_CATEGORIES.includes(sub) : false);

if (ktype && !isUniversal) {
  // OEM-фільтр + fallback якщо 0 збігів
  // відповідь містить filtered: boolean
}
```

**Поведінка route категорії — два уточнення:**
- **Фільтр `isActive`:** неактивні товари (`isActive=false`) приховані скрізь (route категорії тепер це поважає; раніше — ні). Напр. плейсхолдери гами SD-Shafer (0 €/без складу), вимкнені до появи реальної ціни.
- **Товари-привиди в кінці списку:** продукти `price=0` АБО без складу (`quantityStock=0` І `quantityStore=0`) завжди ПІСЛЯ реальних товарів, незалежно від сортування (сервер: пагінація реальні→привиди; клієнт: сорт за ціною не виштовхує 0 € на початок).

> **Увага — регістр назв таблиць Prisma:** назви таблиць чутливі до регістру.
> Правильно: `"Product"`, `"Category"`, `"ProductImage"`.
> Модель `Image` у schema.prisma відповідає таблиці `ProductImage` — перевіряйте `schema.prisma` перед написанням COPY-команд.

---

## 6bis. РЕЗОЛЮЦІЯ SLUG → NODEID (`resolveNodeIds`)

**Файл:** `lib/category-match.ts` (спільна для route категорії та `scripts/validate-4-vehicles.ts`)

Функція `resolveNodeIds(ktype, sub)` визначає TecDoc `assemblyGroupNodeId[]` для slug підкатегорії. Без nodeId TecDoc повертає 1000+ артикулів без фільтру категорії → тихе відсікання.

### Гел категорій (червень 2026)

**~93 категорії figées** у `SLUG_NODEID_OVERRIDE` (вкл. `tambour-de-frein`→`[100033]`; + навмисні троncatures `[]` для реальних gap-ів TecDoc) + `SLUG_SYNONYMS`. Евристика (score/keyword) більше НЕ обчислює нічого на льоту для цих категорій — кожна перевірена та зафіксована. Мультисегментний аудит (`docs/audit-multisegment.md`) підтвердив: для фіксованого `linkageTargetId` арбре ідентичний у P/L/V, тож жодного нового системного gap.

### Порядок резолюції (5 шарів)

```
1. nodeIdCache                       (пам'ять процесу)
2. segmentNodeIdCache                (динамічно виявлені сегментні вузли)
3. SLUG_NODEID_OVERRIDE_BY_SEGMENT   (ручні винятки по сегменту, порожньо за замовч.)
4. SLUG_NODEID_OVERRIDE              (глобальна мапа figé — 89 категорій)
5. scoreFacetsToNodeIds              (евристика: score≥0.6 → SLUG_SYNONYMS≥0.6 → keyword≥0.5 + запобіжник)
```

**Запобіжник проти загального слова (евристика):** keyword-filler типу "composant" присутній у ~62 фасетах → роздуває резолюцію. Якщо >10 nodeId і ≥2 keyword'и → звузити до найрозрізняльнішого keyword. Приклад: `composants-de-direction` 65→3 nodeId.

### Динамічний fallback по сегменту (`resolveNodeIdsDynamic`)

Структурна крихкість: один figé nodeId валідний лише для сегмента, на якому проводився аудит. Приклад: `courroie-de-distribution` = `100411` для Sprinter (ланцюг), але `100411` ВІДСУТНІЙ у дереві VW (Golf/Passat — ремінь) → 0 результатів. Реальні вузли VW: `100085`/`100453` "Kit de courroie crantée".

Механізм (`app/api/category/products/route.ts`): якщо figé nodeId → **0 артикулів TecDoc** АЛЕ сток DB > 0 → `resolveNodeIdsDynamic(kType, slug, linkageType)` розв'язує на **реальному дереві** véhicule (через `getAssemblyGroupFacets` + `scoreFacetsToNodeIds`, ігноруючи overrides), повторний fetch, кеш по `(kType+slug)`. Лог `NODEID_FALLBACK {frozen→resolved, linkageType}` → матеріал для ручного наповнення `SLUG_NODEID_OVERRIDE_BY_SEGMENT`.

### ProductKtypeOverride

Ручні корекції gaps TecDoc без зміни OEM-флоу. Зберігаються в `ProductKtypeOverride`:

```prisma
model ProductKtypeOverride {
  id          Int     @id @default(autoincrement())
  productId   Int
  kTypeNumber Int
  status      String  // "compatible" | "incompatible"
}
```

- `compatible` → включається навіть без OEM-збігу (заповнює gap TecDoc)
- `incompatible` → виключається навіть якщо TecDoc пов'язує (підтверджений хибний позитив)

Seed-скрипт: `scripts/seed-ktype-overrides.ts`

---

## 6ter. ПОШУКОВИЙ ПАРСЕР — `lib/search-parser.ts`

Витягує `(brand, oemRef, keywords)` із довільного рядка. Підтримує комбіновані запити: `"bosch filtre à air"`, `"NRF A0032309011"`, `"651 090 31 52"`.

### API

```typescript
// Завантажити марки з DB (кешується в пам'яті процесу)
const brandSet = await loadBrandSet();

// Розпарсити запит
const result = parseQuery(rawQuery, brandSet);
// → { brand: "BOSCH" | null, oemRef: "A6510903152" | null, keywords: ["filtre", "air"], raw }
```

### Виявлення марки

1. Перебір токенів зліва направо — перша знайдена в `brandSet` виграє.
2. `POSITIONAL_BRANDS` (INA, ATE, NK, ZF…) — прийняті ТІЛЬКИ на початку/кінці або в запиті ≤3 слів.
3. Псевдоніми (`BRAND_ALIASES`): `BILSTEIN→FEBI`, `HENGST→HENGST FILTER`.

### Виявлення OEM-реф

- **Стратегія A:** одиничний токен ≥5 символів із цифрою (після strip роздільників).
- **Стратегія B:** об'єднання суміжних OEM-подібних токенів (`"651 090 31 52"` → `"6510903152"`).

### loadBrandSet() — критерії фільтрації

- Однослівний ключ crossCode, 3–20 символів, ≥2 букви, не починається з цифри
- ≥10 входжень у каталозі
- Виключено: OEM-марки авто (MERCEDES, BMW, VW…), загальні слова (FILTER, BLUE…)
- Результат кешується в пам'яті (`_brandCache`) — один DB-запит за весь час роботи процесу

---

## 6quater. НЕЧІТКИЙ ПОШУК — `lib/fuzzy-search.ts`

Доповнення до загального пошуку (`/search`) через pg_trgm `word_similarity`.
Витягує BOSCH з "bosh", filtre з "filtr", démarreur з "demareur" (друкарські помилки).

**Принцип — ДОПОВНЕННЯ, не заміна:**
- Вмикається ТІЛЬКИ якщо точний пошук (ILIKE) дав < 3 результати (`FUZZY_RESULT_THRESHOLD`).
- Точні результати завжди першими (score 1→6); нечіткі додаються після (флаг `_fuzzy`).
- Поріг схожості 0.5 (`FUZZY_SIM_THRESHOLD`) — підібраний емпірично на prod:
  bosh→BOSCH=0.60, filtr→filtre=0.83 проходять; шум (Boulon, boot) ≤0.40 відсікається.
- Десакцентування (`deaccent` JS + `translate()` SQL, симетрично) — "demareur"→"démarreur".
- Гарди: токени < 4 літер і OEM-рефи (з цифрою) виключені; запит ≥3 символи.

**Інфраструктура:** розширення pg_trgm (1.6) + 3 GIN-індекси `normalize_code(sku/code/crossCode)`
в prod. Індексу на title немає → seq scan ~60 мс на 4800 рядків (прийнятно для рідкісного fallback).

**Документовані межі (трасуються в `scripts/test-fuzzy-search.ts`, 45 кейсів):**
транспозиції літер (bsoch→bosch 0.20) і потрійні помилки (amrtiseur 0.47) — поза покриттям 0.5.

---

## 6quinquies. ГЕЙТ АНТИ-ХИБНОПОЗИТИВІВ (УНІВЕРСАЛЬНИЙ) + TIE-BREAKER МАРКИ

**Файли:** `app/api/category/products/route.ts`, `lib/tecdoc.ts → countArticleVehicleLinkage()`,
`lib/linkage-cache.ts`, `lib/category-match.ts → sharePartType()`, `lib/tecdoc-brand-status.json`.

### Проблема (корінь)
Multi-fit продукт-«забруднювач» показувався, бо його `crossCode` ділив 1-2 OE-réfs зі статтею node,
тоді як його ВЛАСНИЙ номер артикула НЕ прив'язаний до цього авто в TecDoc (напр. пильник STELLOX,
що збігся з Sprinter через випадковий спільний OE Audi).

### Рішення — універсальний гейт (не залежить від жодного flag)
Для КОЖНОГО продукту з ризиковим патерном (`score=1`, збіг ЛИШЕ через ≤2 OE-réfs, ніколи через
власний articleNumber):

```
1. Запобіжник sharePartType: тип продукту == тип статей-джерел? (fetch 'generic' без зображень)
     ТАК  → показати (легітимний продукт правильного типу, просто не для цього авто) — безпека FN
     НІ   → крок 2
2. Живий linkage countArticleVehicleLinkage(art, kType) (searchType=0), кеш 24h:
     here > 0  → показати (реально сумісний)
     here == 0 → крок 3
     here == -1 (мережева помилка) → показати (не діємо; ніколи FN через збій TecDoc)
3. Глобальна перевірка countArticleVehicleLinkage(art):
     global > 0  → ПРИХОВАТИ (відомий TecDoc, але не прив'язаний до цього авто = хибний позитив)
     global == 0 → показати (внутрішній SKU, невідомий TecDoc — недоказово, безпека FN)
```

**Чому так:** гейт ховає лише те, що (а) іншого ТИПУ ніж категорія, (б) відоме TecDoc, (в) не
прив'язане до авто. Легітимні продукти правильного типу (колодки BREMBO/TEXTAR, компресор NISSENS…)
ніколи не ховаються, навіть якщо збіглися через спільний OE.

**Продуктивність** (замір `scripts/gate-perf-measure.ts`, 880 запитів): макс 6 кандидатів/запит,
0 запитів >50, ~335 мс p90 на 1 виклик (виклики паралельні), кеш 24h амортизує повтори. ≪ поріг 1 с.

**Гарантія durabilité:** Andrij може додати будь-який продукт — гейт захищає його автоматично,
без ручного flag і без періодичного QA-аудиту. Доведено `scripts/gate-universel-validate.ts`
(47/47 відомих FP заблоковані без flag; фіктивний продукт заблокований лише за патерном).

### Досліджені й ВІДХИЛЕНІ сигнали (дані не підтвердили)
- `referenceTypeKey` — 43/47 FP мають key='1'/відсутній → фільтр не спрацював би.
- `articleStatusId` — 45/47 джерел FP = статус «Normal» → жодної кореляції.
- `genericArticleId` (тип категорії) — типовий навіть для справжніх FP → не розрізняє.
Лише текстовий `sharePartType` розділяє FP (інший тип) від легітимних (той самий тип).

### Tie-breaker за якістю марки (PDS > CDS)
`lib/tecdoc-brand-status.json` (застиглий кеш `getBrands includeDataSupplierStatus`, 728 марок:
314 PDS + 414 CDS). За РІВНОГО `score` — сертифіковані марки TecDoc вище в списку. Впливає ЛИШЕ на
порядок показу, ніколи на присутність/відсутність продукту.

---

## 6sexies. MATCHING_V2 — БІНАРНИЙ ГІБРИД (лінк-первинний, за флагом `MATCHING_V2`)

Новий рушій сумісності `lib/matching/*`, активний ЛИШЕ при `MATCHING_V2=on` (інакше — старий флоу без
змін). Мета: усунути хибні позитиви OEM-крос-матчингу (продукт показувався за ОДНІЄЮ спільною OE) і
повернути втрачені сумісні (троncація `perPage=50` + артикули, зв'язані лише з двигуном).

**Джерело істини** = множина артикулів, РЕАЛЬНО зв'язаних з авто на сервері TecDoc: **P ∪ M** (агрегат
`linkageTargetType:'P'` + двигуни `type:'M'` за engineId). Двигуни резолвляться через `getLinkageTargets
type:'P'` (працює і для легкових, і для LCV). Реальна пагінація до `maxAllowedPage` (жорсткий cap 5000).

**Правило рішення (`engine.decideBinary`) — бінарне (показано / приховано):**

| Умова | Результат |
|---|---|
| **LINKED** — власний № артикула (sku/code) ∈ set P∪M | Сумісний |
| **CURATED** категорія (є `GENERIC_IDS`, filter viable) → **STRICT**: OE з crossCode ∈ OE-set продукту-типу (`filter.oeOk`) І довжина >6 (без чисто-числових колізій). **Жодного IAM_XREF.** | Сумісний, інакше приховано |
| **UNCURATED** категорія (немає курації / filter !viable — гард) → legacy: **OE_BRAND** (OE, чий mfrId ∈ групі виробника kType) **∪ IAM_XREF** (crossCode == № зв'язаного артикула; виключає réf ≤6 цифр) | Сумісний, інакше приховано |

Жодного бейджа «ймовірно/невизначено» — показуються лише сумісні. Групи виробників — **за mfrId**
(`lib/matching/constructor-groups.ts`, резолвляться з `getMakes`): Opel/Vauxhall — автономна група,
GM містить mfrId 753.

**SENSIBLE_V2 — фільтр `GENERIC_IDS` (анти-забруднення під-компонентами).** Вузол TecDoc містить і
дрібниці (коусинет вала = 3171 OE multi-fit, клапани, муфти). `buildGenericFilter(set, gids)` обмежує
OE-set (і artNo-set) до артикулів курованого `genericArticleId` (`lib/matching/generic-ids.ts`,
**17 категорій**). Так OE рахується, лише якщо її несе СПРАВЖНЯ деталь того самого типу, зв'язана з авто.
Гард: filter !viable → `recordGenericFallback` → сторінка `/matching-health` (модель `MatchingFallbackLog`),
НІКОЛИ не ховає категорію мовчки. Дистрибуція покриває belt **І** chain (nodeIds + generics ланцюга).

**Файли:** `lib/matching/{normalizeRef,engine,cache,apply,constructor-groups}.ts`. Роути
`/api/category/products` і `/api/search/results` проходять через `apply.classifyStockBinary` (кінець
дубльованої логіки). Мертвий fallback «показати весь стік» у `/api/search/plate` видалено.

**Кеш:** `TecdocLinkedSetCache` (Prisma, адитивна міграція `20260703140000_add_tecdoc_linked_set_cache`),
версіонований через `getPegasusVersionInfo2`, stale-while-revalidate, одночасність builds ≤3, TTL 30д,
стійкий репли в пам'ять якщо таблиці ще немає.

**Активація:** `MATCHING_V2` толерантний (`on`/`true`/`1`) — **зараз УВІМКНЕНО в проді** (auto-deploy з
гілки `feature/tecdoc-integration`; міграції застосовуються на старті через `prisma migrate deploy`).

### Потік даних matching (плака → екран)

Прозаїчні мітки — українською; ідентифікатори/типи — англійською (як у коді).

```
PLAQUE  "DS-914-AA"
   │  POST /api/search/results { type:'plate' }        app/api/search/results/route.ts
   │  (сторінка категорії = /api/category/products)     app/api/category/products/route.ts
   ▼
1. PLAQUE → kType
   resolvePlateWithMeta(plate)                          lib/vis.ts
     └─ VIS API → kTypeNumber   (+ cache VehicleLookupCache, VisQuotaSnapshot)
   │
   ▼  ПАРАЛЕЛЬНО:  (A) TecDoc assemblyGroups (lib/tecdoc.ts)  ·  (B) Prisma product.findMany() = stock
   │
   ▼  if (MATCHING_V2())                                lib/matching/apply.ts
2. classifyStockBinary(kType, nodeIds, stock, { sensitiveOf, genericIdsOf })
   a) nodeIds  = resolveNodeIds(kType, slug)            lib/category-match.ts  (distribution = belt+chain)
   b) engineIds= getEngineIds(kType)                    engine.ts  (getLinkageTargets type:'P')
   c) set      = getCachedLinkedSet(kType, nodeIds, eids)  lib/matching/cache.ts
        mem → DB TecdocLinkedSetCache (ключ 's2-'+tecdocVersion)
        └─ MISS → fetchLinkedArticleSet()               lib/matching/engine.ts
              P: getArticles(kType,'P',nodeIds)   ◄─ повна пагінація
              M: ∀ engine getArticles(eid,'M',nodeIds)
              ═══ LinkedArticleSet (джерело істини) ═══
                 artNoIndex        artNo → brands      (рівень a / LINKED)
                 oeToConstructors  OE    → mfrIds
                 artNoToGenerics   artNo → genericIds
                 oeToGenerics      OE    → genericIds   (порteur)
   d) allowed  = kTypeAllowedConstructors(kType)        constructor-groups.ts
   e) gids     = genericIdsForSlug(slug)                generic-ids.ts   (17 курованих)
   f) filter   = buildGenericFilter(set, gids)          engine.ts
        └─ !viable ⇒ recordGenericFallback() → /matching-health   (гард, ніколи не ховає мовчки)
   │
   ▼  ∀ product:
3. decideBinary(p, set, { allowed, sensitive, filter })  engine.ts
     ① p.artNo ∈ set.artNoIndex ?                    → LINKED     ✅ (a)
     ② CURATED (filter.viable):
           ∃ OE(p) ∈ filter.oeOk && length>6 ?       → OE_BRAND   ✅ (b)
           інакше                                    → hidden
           (без IAM_XREF, без OE ≤6 num — 2 класи FP закриті)
     ③ UNCURATED (legacy fallback):
           OE_BRAND (gate конструктора) ∪ IAM_XREF   → compatible / hidden
   │
   ▼  results.filter(d.compatible)  →  JSON  →  UI   (без «можливо»)
```

**Кеші:** `VehicleLookupCache`/`VisQuotaSnapshot` (plate→kType, економія VIS) · `TecdocLinkedSetCache`
(set P∪M, версіонований, TTL 30д) · `MatchingFallbackLog` (гард → `/matching-health`). Обидва роути
збігаються на одному `classifyStockBinary` (кінець дубльованої логіки).

---

## 7. ПОДВІЙНА ФІЛЬТРАЦІЯ КАТЕГОРІЙ

Дві незалежні системи залежно від активної вкладки — не змішуються, не перезаписують одна одну.

### Система 1 — вкладка "En stock": DB categoryId, клієнтська фільтрація

```typescript
// Вибір батьківської категорії → фільтрувати parent + всі діти
activeDbCategoryIds = [parentId, ...childIds]
displayedStock = baseStockResults.filter(p => activeDbCategoryIds.includes(p.categoryId))
// baseStockResults завантажується ОДИН РАЗ і ніколи не перезаписується
```

Вибір дочірньої → `activeDbCategoryIds = [childId]`. API-виклик не робиться.

### Система 2 — вкладка "À commander": assemblyGroupNodeId TecDoc, API-виклик

Клік на вузол TecDoc → `POST /api/search/results` з `assemblyGroupNodeId`.
`baseStockResults` залишається незмінним.

### Зелені бейджи в бічній панелі каталогу

```continue
Filtre à huile  [4 en stock]  ← клік перемикає на "En stock" з фільтром categoryId=39
```

Логіка: `TECDOC_TO_DB_CATEGORY[assemblyGroupName]` → dbCatId → `baseStockResults.filter(p => p.categoryId === dbCatId).length`

### Компоненти бічної панелі

**StockSidebar** (вкладка "En stock"):
- Джерело: `DB_PARENT_CATEGORIES`
- Показує тільки батьків з `dbStockCounts[parent.id] > 0`
- Для батьківських категорій з `UNIVERSAL_DB_PARENT_IDS` (IDs: 40, 98, 104) — відображає бейдж `Universel` замість числового рахунку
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
| VIS: 2500 кліків всього | `lastClickCount` логується при кожному реальному виклику | `VIS_MOCK=true` в розробці — завжди; перевіряти `visQuotaRemaining` у відповіді API |
| `getVehicleDetails()` → null | Неповні дані sandbox для деяких kType | Обгорнуто в try/catch — не критично |
| `getAssemblyGroupFacets()` → 400 | Scope акаунта provider для деяких kType | Обгорнуто в `.catch(() => [])` |
| 0 OEM-збігів зі складом | TecDoc sandbox не завжди повертає oemNumbers | Fallback: universal + весь non-universal склад |
| ~~`perPage` > 100 → 400~~ | Було hard-cap лише в sandbox | **Знято з розширеним доступом prod** — `perPage: 1000` повертає весь набір одним викликом |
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
| ~~будь-який запит~~ | ~~`perPage: 1000`~~ | **Більше не актуально**: з доступом prod `perPage=1000` повертає весь набір (sandbox колись обмежував 100 → 400) |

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

Централізований React Context з localStorage-персистентністю. Монтується у `app/layout.tsx` через `<VehicleProvider>`.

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

V2-дизайн: білий фон, оранжева рамка (`#FF6B00`), без логотипу марки.

**Props:**
```typescript
interface VehicleInfoCardProps {
  naked?: boolean;  // true — без зовнішньої рамки (вбудовано у VehicleSearchWidget)
}
```

**Структура картки (компактна за замовчуванням):**
- Завжди видно: назва авто + CopyBadge номера/VIN
- Один collapsible **"Plus de détails ▼"** (`expanded=false` за замовчуванням) — містить усю сітку технічних даних: Марка, Модель, Моторизація, Кузов, Потужність, Об'єм, Паливо, Привід, Роки, Код мотора, Циліндри, Клапани, Тип мотора, kType TecDoc
- **"Changer de véhicule"** — виклик `clearVehicle()`, orange button

Деталі авто завантажуються через `GET /api/vehicles/details?ktype=N` при монті картки (`useEffect` на `selectedVehicle?.kTypeNumber`).

### VehicleSearchWidget — `components/search/VehicleSearchForms.tsx`

Автономний компонент: використовує `useVehicle()` внутрішньо, не потребує зовнішніх пропсів.

**Розміщення:** головна сторінка (`home-inner.tsx`) і кожна сторінка категорії (`CategoryProducts.tsx`).

**Логіка відображення:**
```typescript
const showCard = !!selectedVehicle && tab === selectedVehicle.searchTab;
// При showCard=true: IconNav прихована, показується тільки VehicleInfoCard
// При showCard=false: IconNav + форма пошуку активного табу
```

**Порядок вкладок і іконки (з `/public/images/`):**

| Позиція | Key | Мітка | Файл іконки |
|---|---|---|---|
| 1 | `PLATE` | Par Plaque | `plaque.jpeg` |
| 2 | `VEH` | Par Véhicule | `voiture.png` |
| 3 | `VIN` | Par VIN | `vin.png` |
| 4 | `REF` | Par Référence | `pieces-de-voiture-2.png` |

**Поведінка вкладок:**
- Клік на вкладку → змінити `tab` (авто не очищується)
- Пошук знайшов авто → `setVehicle({ ...vehicle, searchTab: currentTab })`
- Клік "Changer de véhicule" → `clearVehicle()` (єдиний спосіб очистити авто)
- Іконки без опації (opacity:1 завжди) — активна вкладка виділяється оранжевою підкресленою лінією і текстом

**Зовнішній вигляд:**
- Без авто: `border rounded-2xl` → IconNav → форма пошуку
- З авто і tab === searchTab: `border rounded-2xl` → IconNav → `VehicleInfoCard naked={true}`
- З авто і tab !== searchTab: `border rounded-2xl` → IconNav → форма іншого табу

### CategoryProducts — `components/category/CategoryProducts.tsx`

Client component. Будує URL `GET /api/category/products?slug=X&sub=Y&ktype=N&page=N` при кожній зміні `selectedVehicle.kTypeNumber`.

**Особливості:**
- `VehicleSearchWidget` вбудований вгорі — користувач може змінити авто прямо зі сторінки категорії
- При `filtered === false` показує amber-банер із поясненням fallback
- При `filtered !== false && selectedVehicle` — текст "— compatibles avec votre véhicule"
- При виборі підкатегорії (`sub` встановлений) — заголовок `<h2>` відображається між `VehicleSearchWidget` та списком товарів; ім'я береться з `subcategories.find(s => s.slug === sub)?.name`
- Universal categories (lubrifiants, nettoyant-et-absorbant, climatisation, pneus-jantes-et-accessoires) ніколи не фільтруються — `ktype` ігнорується в API
