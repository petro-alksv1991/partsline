# Partsline — Технічна документація

> **Останнє оновлення:** червень 2026 — повна інтеграція TecDoc

---

## Поточний стан проєкту

### Що працює в продакшні

| Функціональність | Головний файл | Статус |
|---|---|---|
| Пошук за номерним знаком (FR/PL/UA/DE/ES/IT) | `app/api/search/results/route.ts` | ✅ |
| Пошук за VIN (17 символів) | `lib/vis.ts → resolveVin()` | ✅ |
| Пошук за автомобілем (Марка → Модель → Двигун) | `components/home/home-inner.tsx → VehicleSearch` | ✅ |
| Каталог TecDoc (1095+ запчастин на автомобіль) | `lib/tecdoc.ts → getArticlesByVehicle()` | ✅ |
| Технічна картка автомобіля (потужність, об'єм, код двигуна) | `lib/tecdoc.ts → getVehicleDetails()` | ✅ |
| Подвійна бічна панель (склад DB + каталог TecDoc) | `app/search/results/page.tsx` | ✅ |
| 360+ маппінгів TecDoc → категорії DB | `lib/tecdoc-category-map.ts` | ✅ |
| Cross-matching OEM-референсів зі складом | `app/api/search/results/route.ts` | ✅ |

### Що залишилося зробити

| Завдання | Пріоритет |
|---|---|
| Бейдж "TecAlliance TecDoc Inside" (договірне зобов'язання) | Високий |
| Деплой на DigitalOcean (налаштувати змінні середовища) | Високий |
| Продакшн-ключі TecAlliance (sandbox закінчується наприкінці червня 2026) | Критичний |

### Credentials TecDoc — стан sandbox

- **TecDoc API**: sandbox — 7 марок доступні (FAST, FEBI, METZGER, JP GROUP, VIKA, OREX, BOSCH, SKF)
- **VIS API**: sandbox — квота 100 кліків, закінчується наприкінці червня 2026. Використовувати `VIS_MOCK=true` під час розробки.
- **`getLinkageTargets`**: працює з `linkageTargetCountry` (виправлення застосовано — див. §32)

### Швидкий старт

```bash
docker-compose up -d          # PostgreSQL + MinIO
npm install
npx prisma migrate dev
npm run dev                   # http://localhost:3000
```

Мінімальний `.env`:
```env
TECDOC_API_KEY=...
TECDOC_PROVIDER_ID=25902
TECDOC_BASE_URL=https://webservice.tecalliance.services/pegasus-3-0
VIS_BASE_URL=https://vehicle-identification.tecalliance.services
VIS_MOCK=true
DATABASE_URL=postgresql://partsline:partsline@localhost:5432/partsline
```

---

## Зміст

- [Налаштування Windows](#налаштування)
- [Архітектура TecDoc/VIS](#пошук-запчастин-інтеграція-tecdoc)
- [§1–11 — Початкова реалізація PlateSearch](#1-зміни-на-фронтенді)
- [§12 — Рефакторинг: уніфікована архітектура (plate/VIN/ktype)](#12-огляд-нових-файлів)
- [§13 — Уніфікований endpoint POST /api/search/results](#13-уніфікований-api-endpoint--post-apisearchresults)
- [§14 — VIS: resolveVin()](#14-оновлення-vis--libvists)
- [§15 — TecDoc клієнт: getVehicleDetails, oemNumbers](#15-оновлення-tecdoc-клієнта--libtecdocts)
- [§16 — Головна сторінка: PlateSearch, VinSearch](#16-пошук-на-головній-сторінці--componentshomehome-innertsx)
- [§17 — Уніфікована сторінка результатів](#17-уніфікована-сторінка-результатів--appsearchresultspagetsx)
- [§18 — Подвійна фільтрація за категоріями](#18-подвійна-система-фільтрації-за-категоріями)
- [§19 — Мапа категорій TecDoc](#19-мапа-категорій-tecdoc--libtecdoc-category-mapts)
- [§20 — Компоненти бічної панелі](#20-компоненти-бічної-панелі)
- [§21 — Змінні середовища](#21-змінні-середовища--повний-довідник)
- [§22 — Обмеження sandbox](#22-відомі-обмеження-тестові--sandbox-акаунти)
- [§23 — Повний користувацький флоу](#23-повний-користувацький-флоу-поточний-стан)
- [§24 — Додавання нових маппінгів категорій](#24-додавання-нових-маппінгів-tecdoc--db-категорій)
- [§25 — VIS Mock режим](#25-vis-mock-режим)
- [§26 — Обмеження тестового акаунта TecDoc](#26-обмеження-тестового-акаунта-tecdoc)
- [§27 — Синхронізація локальної DB з DigitalOcean](#27-синхронізація-локальної-db-з-digitalocean)
- [§28 — Логіка fallback для складу](#28-логіка-fallback-для-складу)
- [§29 — Заплановані функції](#29-заплановані-функції)
- [§30 — Деплой на DigitalOcean](#30-деплой-на-digitalocean)
- **[§31 — Каскадний пошук за автомобілем ← нове](#31-каскадний-пошук-за-автомобілем--вкладка-par-véhicule)**
- **[§32 — Виправлення vehicle details ← нове](#32-виправлення-vehicle-details--getvehicledetails)**
- **[§33 — Покращення маппінгу категорій ← нове](#33-покращення-маппінгу-категорій)**
- **[§34 — Оновлення дизайну ← нове](#34-оновлення-дизайну)**
- **[§35 — Реалізовані функції ← актуально](#35-реалізовані-функції)**
- **[§36 — Відомі особливості API ← читати в першу чергу](#36-відомі-особливості-api-tecdoc)**

---

## Налаштування

Запуск проєкту для Windows:
1. Встановлюємо Docker
2. Встановлюємо Node.js
3. Запуск: `docker-compose up -d`
4. Перевіряємо: `docker ps`
5. `npm install`
6. Запускаємо міграції Prisma: `npx prisma migrate dev` або, якщо схеми вже згенеровані: `npx prisma db push`
7. Перевіряємо: `npx prisma studio`
8. Запускаємо Next.js: `npm run dev`
9. Для збереження файлів використовується S3-сховище. Для розробки можна використовувати MinIO, який запускається в Docker.
10. Якщо проєкт піднімається вперше — зайдіть на http://localhost:9001 і створіть репозиторій `partsline`. Для розробки використовується `partsline`.
11. У `.env` потрібно прописати доступ до БД.
12. У `.env` потрібно прописати доступ до S3.

---

## Пошук запчастин (інтеграція TecDoc)

Цей проєкт інтегрує API TecAlliance TecDoc Pegasus 3.0 для пошуку запчастин за номерним знаком.

### Налаштування

Облікові дані надаються TecAlliance після підписання договору.
Додайте наступне у `.env`:

```env
TECDOC_API_KEY=your_key
TECDOC_PROVIDER_ID=your_provider_id
TECDOC_BASE_URL=https://webservice.tecalliance.services/pegasus-3-0
VIS_BASE_URL=https://vehicle-identification.tecalliance.services
```

### Архітектура

Інтеграція складається з трьох головних компонентів:

#### 1. VIS (Vehicle Identification Service) — `lib/vis.ts`
- Перетворює номерні знаки на інформацію про автомобіль
- Підтримує кілька країн (FR, PL, UA, DE, ES, IT)
- Повертає `kTypeNumber` (ідентифікатор автомобіля TecDoc), марку, модель
- Автентифікація: заголовок X-Api-Key + X-Provider

#### 2. TecDoc API клієнт — `lib/tecdoc.ts`
- Отримує каталог запчастин для автомобілів за kTypeNumber
- Дві основні функції:
  - `getArticlesByVehicle()` — отримати артикули/запчастини для конкретного автомобіля
  - `getAssemblyGroupFacets()` — отримати дерево категорій для фільтрації
- За замовчуванням `linkageTargetType = 'P'` охоплює легкові авто + мотоцикли + LCV
- Повертає дані артикулів: номер, виробник, опис, зображення

#### 3. API endpoint пошуку за номером — `app/api/search/plate/route.ts`
- **POST /api/search/plate** — повний флоу TecDoc
  - Запит: `{ plate: string, country?: string, assemblyGroupNodeId?: number }`
  - Флоу: номерний знак → VIS → kType → артикули TecDoc → перевірка складу
  - Відповідь: інформація про авто + артикули TecDoc з наявністю на складі
- **GET /api/search/plate?q=...** — локальний пошук товарів (існуюча функціональність)

### Реалізація фронтенду

#### Форма пошуку на головній сторінці — `components/home/home-inner.tsx`
- Компонент `PlateSearch` з вибором країни
- Форма надсилає запит на POST /api/search/plate
- Обробляє стани завантаження та повідомлення про помилки
- Зберігає результати в sessionStorage і перенаправляє на сторінку результатів

#### Сторінка результатів — `app/search/plate/page.tsx`
- Відображає інформацію про автомобіль (марка, модель, kType)
- Показує артикули у двох секціях:
  - **В наявності** — запчастини на місцевому складі (зелений бейдж)
  - **Інші доступні запчастини** — запчастини з каталогу TecDoc
- Кожна картка артикула показує: зображення, опис, референс, виробник, кількість

### Флоу використання

1. Користувач вводить номерний знак на головній сторінці (наприклад, "AB-123-CD")
2. Фронтенд викликає POST /api/search/plate
3. Бекенд:
   - Викликає VIS API для перетворення номера → kType автомобіля
   - Викликає TecDoc API для отримання артикулів для цього kType
   - Запитує локальну базу даних Product для перевірки наявності
   - Об'єднує результати: каталог TecDoc + інформація про місцевий склад
4. Користувач бачить результати з бейджами наявності

### Інтеграція з базою даних

API зіставляє номери артикулів TecDoc з локальною таблицею `Product`:
- Зіставлення за полем `Product.sku`
- Перевіряє `quantityStore` + `quantityStock` для наявності
- Враховує тільки активні товари (`isActive = true`)

### Юридичні вимоги та відповідність

> Ця інтеграція регулюється Умовами та положеннями TecAlliance.
> Дані TecDoc не можуть бути перепродані або використані поза межами підписаного договору.
> Знак "TecAlliance TecDoc Inside" повинен відображатися в додатку згідно з договірними зобов'язаннями.

---

## Зміни в реалізації — інтеграція TecDoc

Цей розділ документує всі зміни коду для реалізації пошуку за номерним знаком. Ці зміни підключають існуючу бекенд-інтеграцію TecDoc/VIS (`lib/vis.ts`, `lib/tecdoc.ts`) до фронтенду.

### 1. Зміни на фронтенді

#### `components/home/home-inner.tsx` (рядки 202-297)

**Змінено:** компонент `PlateSearch`

**ДО:**
```typescript
function PlateSearch() {
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      {/* Form fields... */}
    </form>
  );
}
```

**ПІСЛЯ:**
```typescript
function PlateSearch() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const form = new FormData(e.currentTarget);
    const plate = String(form.get("plate") ?? "").trim();
    const country = String(form.get("country") ?? "FR");

    if (!plate) {
      setError("Veuillez entrer une plaque d'immatriculation");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/search/plate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plate, country }),
      });

      const data = await response.json();

      if (!response.ok || !data.ok) {
        setError(data.error || "Erreur lors de la recherche");
        setLoading(false);
        return;
      }

      // Store results with unique key and timestamp
      const storageKey = `plateSearch_${plate}_${Date.now()}`;
      sessionStorage.setItem(storageKey, JSON.stringify(data));

      // Navigate to results page
      router.push(`/search/plate?plate=${encodeURIComponent(plate)}&key=${encodeURIComponent(storageKey)}`);
    } catch (err) {
      setError("Erreur de connexion au serveur");
      setLoading(false);
    }
  }

  return (
    <div>
      <form onSubmit={onSubmit}>
        {/* Form fields with disabled={loading} */}
      </form>
      {error && <div className="error">{error}</div>}
    </div>
  );
}
```

**Що змінилося:**
- Додано управління станом (`loading`, `error`)
- Реалізовано обробник `onSubmit` з викликом API на `POST /api/search/plate`
- Додано валідацію форми
- Зберігає результати API в sessionStorage з унікальним ключем-мітою часу
- Перенаправляє на сторінку результатів з параметрами
- Додано стани завантаження для полів форми
- Додано відображення повідомлень про помилки

---

#### `app/search/plate/page.tsx` (НОВИЙ ФАЙЛ — 258 рядків)

**Створено:** повний компонент сторінки результатів

**TypeScript інтерфейси:**
```typescript
interface TecDocArticle {
  dataSupplierId: number;
  articleNumber: string;
  mfrId: number;
  mfrName: string;
  genericArticleDescription: string;
  genericArticleId: number;
  legacyArticleId: number;
  imageUrl?: string;
  inStock: boolean;
  stockQty?: number;
}

interface PlateSearchResult {
  ok: boolean;
  kTypeNumber: number;
  vehicle: { carName: string; mfrName: string };
  totalFromTecDoc: number;
  results: TecDocArticle[];
}
```

**Основні функції компонента:**
- **Клієнтський компонент** на Next.js App Router
- **Подвійна стратегія завантаження даних:**
  1. **Швидкий шлях:** спочатку перевіряє sessionStorage (миттєве відображення)
  2. **Fallback:** повторно запитує API, якщо sessionStorage порожній (надійність)
- **Управління станом:** `results`, `loading`, `error`
- **URL-параметри:** зчитує `plate` та `storageKey` з URL

**Логіка завантаження даних (рядки 39-96):**
```typescript
useEffect(() => {
  if (!plate) {
    router.push("/");
    return;
  }

  // Try sessionStorage first (fast path)
  if (storageKey) {
    const storedResults = sessionStorage.getItem(storageKey);
    if (storedResults) {
      try {
        const data = JSON.parse(storedResults);
        setResults(data);
        setLoading(false);
        sessionStorage.removeItem(storageKey);
        return;
      } catch (err) {
        // Continue to re-fetch below
      }
    }
  }

  // Fallback: Re-fetch from API
  async function fetchResults() {
    try {
      const response = await fetch("/api/search/plate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plate }),
      });

      const data = await response.json();

      if (!response.ok || !data.ok) {
        setError(data.error || "Erreur lors de la recherche");
        setLoading(false);
        return;
      }

      setResults(data);
      setLoading(false);
    } catch (err) {
      setError("Erreur lors du chargement des résultats");
      setLoading(false);
    }
  }

  fetchResults();
}, [plate, storageKey, router]);
```

**UI-компоненти:**
1. **Стан завантаження:** повідомлення "Chargement des résultats..."
2. **Стан помилки:** червоне поле з посиланням "Retour à l'accueil"
3. **Відображення результатів:**
   - Інформація про автомобіль (виробник, модель, kType, кількість артикулів)
   - Дві секції:
     - "En stock" — запчастини в наявності (зелений бейдж з кількістю)
     - "Autres pièces disponibles" — запчастини з каталогу TecDoc
   - Адаптивна сітка (1/2/3 колонки)
   - Кнопка "Nouvelle recherche"

**Компонент ArticleCard (рядки 211-257):**
```typescript
function ArticleCard({ article }: { article: TecDocArticle }) {
  return (
    <article className="border rounded-2xl p-4">
      {article.inStock && (
        <div className="stock-badge">
          En stock {article.stockQty ? `(${article.stockQty})` : ""}
        </div>
      )}

      <div className="image-container">
        {article.imageUrl ? (
          <img src={article.imageUrl} alt={article.genericArticleDescription} />
        ) : (
          <span>Photo indisponible</span>
        )}
      </div>

      <div>
        <h3>{article.genericArticleDescription}</h3>
        <p><strong>Référence:</strong> {article.articleNumber}</p>
        <p><strong>Fabricant:</strong> {article.mfrName}</p>
      </div>

      {article.inStock ? (
        <button className="add-to-cart">Ajouter au panier</button>
      ) : (
        <button className="order">Commander</button>
      )}
    </article>
  );
}
```

---

### 2. Зміни на бекенді

#### `app/api/search/plate/route.ts` (рядки 123-251)

**Змінено:** endpoint `POST` — повний флоу інтеграції TecDoc

**Формат запиту:**
```typescript
{
  plate: string;              // e.g., "AA-229-TQ"
  country?: string;           // default: "FR"
  assemblyGroupNodeId?: number;
  page?: number;              // default: 1
  perPage?: number;           // default: 50
}
```

**Флоу реалізації:**

**1. Інтеграція VIS API (рядки 145-167):**
```typescript
try {
  const [vehicle] = await resolvePlate(plate.trim());
  kTypeNumber = vehicle.kTypeNumber;
  carName = vehicle.carName;
  mfrName = vehicle.mfrName;
  log.info({ kTypeNumber, carName, mfrName }, 'VIS resolved');
} catch (err) {
  if (err instanceof VISError) {
    const status = err.statusCode === 404 ? 404 : 502;
    return NextResponse.json({ ok: false, error: err.message }, { status });
  }
  return NextResponse.json(
    { ok: false, error: 'Internal error during plate resolution' },
    { status: 500 }
  );
}
```

**2. Інтеграція TecDoc API (рядки 169-195):**
```typescript
try {
  const result = await getArticlesByVehicle({
    kTypeNumber,
    assemblyGroupNodeIds: assemblyGroupNodeId,
    articleCountry: 'FR',
    lang: 'fr',
    page,
    perPage,
  });
  totalFromTecDoc = result.totalMatchingArticles;
  tecDocArticles = result.articles;
  log.info({ totalFromTecDoc, fetched: tecDocArticles.length }, 'TecDoc articles fetched');
} catch (err) {
  if (err instanceof TecDocError) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 502 });
  }
  return NextResponse.json(
    { ok: false, error: 'Internal error during parts lookup' },
    { status: 500 }
  );
}
```

**3. Перевірка наявності на складі (рядки 197-225):**
```typescript
const articleNumbers = tecDocArticles.map((a) => a.articleNumber);
let stockMap = new Map<string, number>();

if (articleNumbers.length > 0) {
  try {
    const stockItems = await prisma.product.findMany({
      where: {
        sku: { in: articleNumbers },
        OR: [
          { quantityStore: { gt: 0 } },
          { quantityStock: { gt: 0 } },
        ],
        isActive: true,
      },
      select: { sku: true, quantityStore: true, quantityStock: true },
    });

    stockMap = new Map(
      stockItems
        .filter((s) => s.sku !== null)
        .map((s) => [s.sku!, s.quantityStore + s.quantityStock])
    );
    log.info({ inStockCount: stockMap.size }, 'Stock lookup done');
  } catch (err) {
    // Non-fatal: degrade gracefully
    log.error({ error: err }, 'Prisma stock lookup error (non-fatal)');
  }
}
```

**4. Об'єднання відповіді (рядки 227-251):**
```typescript
const response: TecDocSearchResult = {
  ok: true,
  kTypeNumber,
  vehicle: { carName, mfrName },
  totalFromTecDoc,
  results: tecDocArticles.map((article) => {
    const stockQty = stockMap.get(article.articleNumber);
    return {
      ...article,
      inStock: stockQty !== undefined && stockQty > 0,
      ...(stockQty !== undefined && { stockQty }),
    };
  }),
};

return NextResponse.json(response, {
  status: 200,
  headers: { 'Cache-Control': 'no-store' },
});
```

**Формат відповіді:**
```json
{
  "ok": true,
  "kTypeNumber": 23486,
  "vehicle": {
    "carName": "RENAULT TWINGO II (CN0_)",
    "mfrName": "RENAULT"
  },
  "totalFromTecDoc": 500,
  "results": [
    {
      "dataSupplierId": 123,
      "articleNumber": "FT00421",
      "mfrId": 45,
      "mfrName": "FAST",
      "genericArticleDescription": "Résistance, pulseur d'air habitacle",
      "genericArticleId": 789,
      "legacyArticleId": 456,
      "imageUrl": "https://...",
      "inStock": false
    }
  ]
}
```

---

### 3. Зведена таблиця змінених файлів

| Файл | Тип | Змінені рядки | Опис |
|------|-----|---------------|------|
| `components/home/home-inner.tsx` | Змінено | 202-297 | Додано інтеграцію API до форми PlateSearch |
| `app/search/plate/page.tsx` | Створено | 1-258 | Нова сторінка результатів з подвійною стратегією завантаження |
| `app/api/search/plate/route.ts` | Змінено | 123-251 | Додано POST endpoint з флоу TecDoc |
| `README.md` | Змінено | 16-96 | Додано документацію інтеграції TecDoc |

---

### 4. Ключові технічні рішення

**Чому sessionStorage з fallback на повторний запит до API?**
- **Проблема:** React Strict Mode в розробці запускає `useEffect` двічі, очищаючи sessionStorage при першому монтуванні
- **Рішення:** подвійна стратегія гарантує відображення результатів:
  1. Спочатку перевіряємо sessionStorage (швидко, без API-виклику)
  2. Fallback на API-запит, якщо кеш порожній (надійність)

**Чому окремі секції "En stock" і "Autres pièces"?**
- **Бізнес-вимога:** чітко розрізняти локально доступні та замовні запчастини
- **Користь для користувача:** миттєва видимість запчастин готових до відправки проти замовних

**Чому зіставлення за SKU, а не за номером артикула?**
- **Дизайн БД:** поле `Product.sku` зберігає номери деталей виробника
- **Перехресне посилання:** `articleNumber` TecDoc збігається з SKU в локальному складі
- **Гнучкість:** дозволяє управляти складом незалежно від ID TecDoc

---

### 5. Тестування реалізації

**Тест 1: Французький номерний знак**
```
Вхід: AA-229-TQ (Франція)
Очікується: RENAULT TWINGO II, 500 артикулів, 50 відображено
Статус: ✅ Перевірено, працює
```

**Тест 2: Невірний номер**
```
Вхід: INVALID123
Очікується: повідомлення про помилку "Aucun véhicule trouvé"
Статус: ✅ Обробка помилок працює
```

**Тест 3: Наявність на складі**
```
Сценарій: артикул TecDoc збігається з Product.sku
Очікується: зелений бейдж "En stock" з кількістю
Статус: ✅ Перехресне зіставлення з БД працює
```

---

### 6. Реалізовані функції

✅ **Пошук за номерним знаком з головної сторінки** — підтримка кількох країн (FR, PL, UA, DE, ES, IT)
✅ **Інтеграція каталогу TecDoc** — доступ в реальному часі до 500+ запчастин на автомобіль
✅ **Ідентифікація автомобіля** — автоматична розшифровка VIS (марка, модель, kType)
✅ **Наявність на місцевому складі** — зіставлення з базою даних Product
✅ **Адаптивна сторінка результатів** — зручний UI з зображеннями, референсами, статусом наявності
✅ **Двошарове відображення** — розділяє наявні та замовні запчастини
✅ **Надійність fallback** — результати завжди відображаються (sessionStorage + API)
✅ **Обробка помилок** — зручні для користувача повідомлення на всіх рівнях
✅ **Стани завантаження** — покращений UX під час API-викликів

---

### 7. Нотатки з обслуговування

**Налагодження:**
- Логи в консолі з префіксами `[PlateSearch]` та `[PlateSearchResults]`
- Серверні логи використовують структуроване логування через `logger` з `lib/logger.ts`
- Перевіряти вкладку Network у DevTools браузера для деталей API-відповіді

**Поширені проблеми:**
- **"Aucun résultat trouvé"** → перевірити credentials VIS/TecDoc API в `.env`
- **Склад не відображається** → переконатися, що `Product.sku` збігається з номерами артикулів TecDoc
- **Зображення не завантажуються** → зображення TecDoc вимагають `includeAll: true` в API-запиті

**Продуктивність:**
- За замовчуванням: 50 артикулів на сторінку (налаштовується через параметр `perPage`)
- Розшифровка VIS: ~200-300ms
- Запит TecDoc: ~100-200ms
- Запит до БД: ~10-50ms
- Загальний час відповіді: ~400-500ms

---

## Оновлення: перемикач перегляду та пагінація (червень 2026)

### 8. Покращені UX-функції

Це оновлення додає систему фільтрації на основі перемикача та клієнтську пагінацію для кращого користувацького досвіду.

#### 8.1 Реалізація перемикача перегляду

**Файл: `app/search/plate/page.tsx` (рядки 37, 165-194)**

**Новий стан:**
```typescript
const [viewMode, setViewMode] = useState<"IN_STOCK" | "TO_ORDER">("IN_STOCK");
```

**Логіка фільтрації:**
```typescript
// Separate articles by stock availability
const inStockResults = results.results.filter((r) => r.inStock);
const toOrderResults = results.results.filter((r) => !r.inStock);

// Display results based on toggle
const displayedResults = viewMode === "IN_STOCK" ? inStockResults : toOrderResults;
```

**UI перемикача (рядки 163-194):**
```typescript
<div className="mt-8 flex gap-3">
  <button
    onClick={() => setViewMode("IN_STOCK")}
    className={`px-6 py-3 rounded-xl font-semibold transition-all ${
      viewMode === "IN_STOCK"
        ? "bg-green-600 text-white shadow-md"
        : "bg-white border border-gray-300 text-gray-700 hover:bg-gray-50"
    }`}
  >
    <span className="flex items-center gap-2">
      En stock
      <span className="px-2 py-0.5 rounded-full bg-white/20 text-sm">
        {inStockResults.length}
      </span>
    </span>
  </button>
  <button
    onClick={() => setViewMode("TO_ORDER")}
    className={`px-6 py-3 rounded-xl font-semibold transition-all ${
      viewMode === "TO_ORDER"
        ? "bg-blue-600 text-white shadow-md"
        : "bg-white border border-gray-300 text-gray-700 hover:bg-gray-50"
    }`}
  >
    <span className="flex items-center gap-2">
      À commander
      <span className="px-2 py-0.5 rounded-full bg-white/20 text-sm">
        {toOrderResults.length}
      </span>
    </span>
  </button>
</div>
```

**Функції:**
- **Два режими перегляду:**
  - **"En stock"** (зелений): показує тільки запчастини в наявності (БД DigitalOcean)
  - **"À commander"** (синій): показує всі інші запчастини з каталогу TecDoc
- **Візуальний зворотний зв'язок:**
  - Активна кнопка має кольоровий фон (зелений/синій) з тінню
  - Неактивна кнопка має білий фон з рамкою
  - Плавні переходи при зміні стану
- **Лічильники:** лічильники в реальному часі з кількістю елементів у кожній категорії
- **Початковий стан:** відкривається з виглядом "En stock" (найважливіше для негайної покупки)

#### 8.2 Реалізація пагінації

**Управління станом (рядки 35-36):**
```typescript
const [currentPage, setCurrentPage] = useState(1);
const [loadingPage, setLoadingPage] = useState(false);
```

**Функція завантаження сторінки (рядки 100-124):**
```typescript
const loadPage = async (page: number) => {
  if (!plate || loadingPage) return;

  setLoadingPage(true);
  try {
    const response = await fetch("/api/search/plate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plate, page }),
    });

    const data = await response.json();

    if (response.ok && data.ok) {
      setResults(data);
      setCurrentPage(page);
      // Scroll to top of results
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  } catch (err) {
    console.error('[PlateSearchResults] Page load error:', err);
  } finally {
    setLoadingPage(false);
  }
};
```

**UI пагінації (рядки 225-248):**
```typescript
{results.totalFromTecDoc > perPage && (
  <div className="mt-8 flex items-center justify-center gap-4">
    <button
      onClick={() => loadPage(currentPage - 1)}
      disabled={!hasPrevPage || loadingPage}
      className="px-4 py-2 rounded-xl border bg-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
    >
      ← Page précédente
    </button>

    <div className="text-sm text-gray-600">
      Page {currentPage} sur {totalPages}
      {loadingPage && <span className="ml-2 text-blue-600">Chargement...</span>}
    </div>

    <button
      onClick={() => loadPage(currentPage + 1)}
      disabled={!hasNextPage || loadingPage}
      className="px-4 py-2 rounded-xl border bg-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
    >
      Page suivante →
    </button>
  </div>
)}
```

**Функції:**
- **Серверна пагінація:** завантажує нову сторінку з TecDoc API
- **Стани завантаження:** кнопка вимкнена + індикатор завантаження під час запиту
- **Автопрокрутка:** плавна прокрутка вгору при зміні сторінки
- **Лічильник сторінок:** показує поточну сторінку / загальну кількість
- **Умовне відображення:** показується тільки якщо totalFromTecDoc > 50

#### 8.3 Оновлений компонент ArticleCard

**Файл: `app/search/plate/page.tsx` (рядки 262-251)**

**ДО:**
```typescript
function ArticleCard({ article }: { article: TecDocArticle }) {
  return (
    <article className="border rounded-2xl p-4 flex flex-col gap-3 relative">
      <div className="absolute top-2 right-2 bg-green-600 text-white text-xs px-2 py-1 rounded-lg">
        En stock {article.stockQty ? `(${article.stockQty})` : ""}
      </div>
      {/* ... */}
      <button className="mt-auto rounded-xl px-4 py-2 bg-green-600 text-white hover:bg-green-700">
        Ajouter au panier
      </button>
    </article>
  );
}
```

**ПІСЛЯ:**
```typescript
function ArticleCard({
  article,
  isInStockView
}: {
  article: TecDocArticle;
  isInStockView: boolean;
}) {
  return (
    <article className="border rounded-2xl p-4 flex flex-col gap-3 relative">
      {/* Stock badge - only show for in-stock items */}
      {article.inStock && (
        <div className="absolute top-2 right-2 bg-green-600 text-white text-xs px-2 py-1 rounded-lg">
          En stock {article.stockQty ? `(${article.stockQty})` : ""}
        </div>
      )}

      {/* Image, title, reference, manufacturer */}

      <button className="mt-auto rounded-xl px-4 py-2 bg-black text-white hover:bg-gray-800 transition-colors">
        Ajouter au panier
      </button>
    </article>
  );
}
```

**Що змінилося:**
- **Умовний бейдж наявності:** відображається тільки для `article.inStock === true`
- **Універсальна кнопка "Ajouter au panier":** однакова кнопка для наявних і замовних
- **Єдиний стиль:** чорна кнопка (відповідає темі сайту) замість зеленої
- **Додано проп `isInStockView`:** дозволяє налаштування залежно від активного режиму

#### 8.4 Повідомлення для порожнього стану

**Файл: `app/search/plate/page.tsx` (рядки 210-222)**

```typescript
{displayedResults.length > 0 ? (
  <section className="mt-6">
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {displayedResults.map((article) => (
        <ArticleCard key={article.articleNumber} article={article} isInStockView={viewMode === "IN_STOCK"} />
      ))}
    </div>
  </section>
) : (
  <div className="mt-6 p-6 rounded-xl bg-gray-50 border border-gray-200">
    <p className="text-gray-800 font-semibold">
      {viewMode === "IN_STOCK"
        ? "Aucune pièce en stock pour cette page"
        : "Aucune pièce à commander sur cette page"}
    </p>
    <p className="text-gray-600 text-sm mt-2">
      {viewMode === "IN_STOCK"
        ? "Les pièces en stock du garage ne sont pas disponibles sur cette page. Essayez de naviguer vers d'autres pages ou consultez les pièces à commander."
        : "Toutes les pièces de cette page sont déjà en stock dans notre garage."}
    </p>
  </div>
)}
```

**Функції:**
- **Контекстні повідомлення:** різні повідомлення для кожного режиму
- **Корисні підказки:** скеровує користувача переключитися або перегорнути сторінки
- **Чистий дизайн:** сірий фон із ледь помітною рамкою (не тривожний червоний)

---

### 9. Оновлені реалізовані функції

✅ **Пошук за номерним знаком з головної сторінки** — підтримка кількох країн (FR, PL, UA, DE, ES, IT)
✅ **Інтеграція каталогу TecDoc** — доступ в реальному часі до 500+ запчастин
✅ **Ідентифікація автомобіля** — автоматична розшифровка VIS (марка, модель, kType)
✅ **Наявність на місцевому складі** — зіставлення з базою даних Product
✅ **Адаптивна сторінка результатів** — зручний UI з зображеннями, референсами, статусом
✅ **Система перемикача** — переключення між "En stock" і "À commander" (**НОВЕ**)
✅ **Клієнтська пагінація** — навігація по сторінках результатів TecDoc (**НОВЕ**)
✅ **Універсальна кнопка кошика** — однакова "Ajouter au panier" для всіх товарів (**НОВЕ**)
✅ **Надійність fallback** — результати завжди відображаються (sessionStorage + API)
✅ **Обробка помилок** — зручні для користувача повідомлення на всіх рівнях
✅ **Стани завантаження** — покращений UX під час API-викликів

---

### 10. Зведення бізнес-логіки

**Маппінг джерел складу:**
- **"En stock"** → PostgreSQL DigitalOcean (`Product.sku` збігається з `articleNumber` TecDoc)
- **"À commander"** → каталог TecDoc (товари відсутні в локальній БД Product)

**Флоу користувача:**
1. Користувач шукає за номерним знаком на головній сторінці
2. Сторінка результатів показує інформацію про авто + кнопки перемикача з лічильниками
3. **Початковий вигляд:** "En stock" (негайна доступність)
4. Користувач може переключитися на "À commander" для перегляду всього каталогу TecDoc
5. Обидва вигляди показують кнопку "Ajouter au panier" (логіка кошика обробляє наявне/замовне)
6. Пагінація доступна якщо загальна кількість результатів > 50

**Технічні переваги:**
- **Зменшення когнітивного навантаження:** чітке розділення доступних і замовних
- **Продуктивність:** рендерить тільки відфільтровані елементи (не всі 500 одразу)
- **Гнучкість:** перемикач зберігається під час навігації по сторінках
- **Масштабованість:** можна розширити фільтрами (категорія, ціна, марка) за тим самим шаблоном

---

## Оновлення: динамічний формат номерного знака (червень 2026)

### 11. Покращення формату номерного знака для кожної країни

Поле вводу номерного знака тепер динамічно оновлює placeholder відповідно до обраної країни.

#### 11.1 Реалізація

**Файл: `components/home/home-inner.tsx` (компонент PlateSearch)**

**Доданий стан:**
```typescript
const [selectedCountry, setSelectedCountry] = useState("FR");

// Plate format examples per country
const plateFormats: Record<string, string> = {
  FR: "AA-123-AA",
  PL: "AB 12345",
  UA: "AA 1234 BB",
  DE: "B-AB 1234",
  ES: "1234 ABC",
  IT: "AB 123 CD",
};
```

**Оновлений елемент select:**
```typescript
<select
  name="country"
  value={selectedCountry}
  onChange={(e) => setSelectedCountry(e.target.value)}
  disabled={loading}
>
  {["FR", "PL", "UA", "DE", "ES", "IT"].map((c) => (
    <option key={c} value={c}>{c}</option>
  ))}
</select>
```

**Динамічний placeholder:**
```typescript
<input
  name="plate"
  placeholder={plateFormats[selectedCountry] || "AA-123-AA"}
  required
  disabled={loading}
/>
```

#### 11.2 Підтримувані формати номерних знаків

| Країна | Код | Формат placeholder | Приклад |
|--------|-----|-------------------|---------|
| Франція | FR | AA-123-AA | AB-123-CD |
| Польща | PL | AB 12345 | WA 12345 |
| Україна | UA | AA 1234 BB | AB 1234 CD |
| Германія | DE | B-AB 1234 | B-MW 1234 |
| Іспанія | ES | 1234 ABC | 1234 BCD |
| Італія | IT | AB 123 CD | AB 123 CD |

#### 11.3 Досвід користувача

**До:**
- Статичний placeholder "AA-123-AA" незалежно від вибору країни
- Користувачі могли бути збентежені правильним форматом для своєї країни

**Після:**
- Placeholder оновлюється миттєво при зміні країни
- Чітка візуальна підказка правильного формату
- Кращий UX для міжнародних користувачів (PL, UA, DE, ES, IT)

#### 11.4 Технічні деталі

**Шаблон контрольованого компонента:**
- Вибір країни тепер є контрольованим компонентом з `value={selectedCountry}`
- Оновлення стану викликають негайний перерендеринг з новим placeholder
- Не потрібно оновлювати сторінку або робити API-виклик для зміни placeholder

**Обробка fallback:**
```typescript
placeholder={plateFormats[selectedCountry] || "AA-123-AA"}
```
- Якщо код країни не знайдено в маппінгу, за замовчуванням використовується французький формат
- Запобігає невизначеним значенням placeholder

---

## Великий рефакторинг: уніфікована архітектура пошуку (червень 2026)

Це оновлення замінює пошук тільки за номером на спільний бекенд + спільний фронтенд з підтримкою **номерного знака / VIN / kType** в одному уніфікованому флоу.

---

### 12. Огляд нових файлів

| Файл | Роль |
|------|------|
| `app/api/search/results/route.ts` | Уніфікований POST endpoint — номер, VIN, kType |
| `app/search/results/page.tsx` | Уніфікована сторінка результатів — подвійний вигляд склад + каталог |
| `app/search/plate/page.tsx` | Тонкий редирект → `/search/results?type=plate&...` |
| `lib/vis.ts` | Додано `resolveVin()` поруч із існуючим `resolvePlate()` |
| `lib/tecdoc.ts` | Додано `getVehicleDetails()`, маппінг `oemNumbers`, тип `VehicleDetails` |
| `lib/tecdoc-category-map.ts` | Маппінг assemblyGroupName TecDoc → categoryId в БД |

---

### 13. Уніфікований API endpoint — `POST /api/search/results`

**Файл:** `app/api/search/results/route.ts`

Єдиний endpoint для всіх трьох типів пошуку.

#### Запит

```typescript
{
  type: "plate" | "vin" | "ktype";
  q: string;               // plate number, VIN, or kTypeNumber
  page?: number;           // default: 1
  perPage?: number;        // default: 50
  assemblyGroupNodeId?: number;  // optional TecDoc category filter
}
```

#### Відповідь

```typescript
{
  ok: true;
  kTypeNumber: number;
  allVehicles: VISVehicle[];      // all matches from VIS (may be > 1)
  vehicle: {
    carName: string;
    mfrName: string;
    details: VehicleDetails | null;  // power, displacement, engine code, etc.
  };
  assemblyGroups: AssemblyGroup[];   // full TecDoc category tree (413 entries)
  totalFromTecDoc: number;
  catalogResults: TecDocArticle[];   // articles for the current page/filter
  stockResults: StockProduct[];      // in-stock products with categoryId
}
```

#### Внутрішній флоу

```
POST body
  │
  ├─ type=plate  → lib/vis.ts resolvePlate()  → kTypeNumber
  ├─ type=vin    → lib/vis.ts resolveVin()    → kTypeNumber
  └─ type=ktype  → parseInt(q)               → kTypeNumber
        │
        ├── Promise.all([
        │     getArticlesByVehicle({ kTypeNumber, assemblyGroupNodeId })
        │     getAssemblyGroupFacets(kTypeNumber, 'P')
        │     getVehicleDetails(kTypeNumber)             ← non-fatal, returns null on error
        │   ])
        │
        └── Prisma.product.findMany({ isActive, qty > 0, categoryId })
              │
              └── OEM cross-match  →  stockResults
```

#### OEM перехресне зіставлення референсів

Зіставлення зі складом використовує двоетапний підхід:

1. **Побудова OEM-набору** з усіх номерів артикулів TecDoc + полів `oemNumbers`:
   ```typescript
   const normalize = (ref: string) => ref.replace(/[\s\-]/g, '').toUpperCase();
   for (const article of tecDocArticles) {
     oemSet.add(normalize(article.articleNumber));
     for (const oe of article.oemNumbers) {
       oemSet.add(normalize(oe.articleNumber));
     }
   }
   ```

2. **Зіставлення з товарами БД** за `sku`, `code` і `crossCode`:
   ```typescript
   // crossCode entries can have prefixes like "BOSCH: 0261210170"
   const crossRefs = product.crossCode
     .split(/[,\r\n]+/)
     .map(r => r.replace(/^[A-Z][A-Z\s\.\+\-]*:\s*/, ''));  // strip "BRAND: " prefix

   return refs.some(r => oemSet.has(normalize(r)));
   ```

3. **Fallback**: якщо 0 OEM-збігів → повернути всі товари на складі (покриває тестові акаунти, де TecDoc не повертає OEM-номери).

---

### 14. Оновлення VIS — `lib/vis.ts`

#### Додано: `resolveVin(vin, lang)`

Розшифровує 17-символьний VIN у список об'єктів `VISVehicle`.

```typescript
export async function resolveVin(vin: string, lang = 'fr'): Promise<VISVehicle[]>
```

- Валідує формат: `/^[A-HJ-NPR-Z0-9]{17}$/` (I, O, Q виключені згідно ISO 3779)
- Mock-режим: `VIS_MOCK=true` повертає тестовий автомобіль (kType 108006, MERCEDES-BENZ C S205)
- Реальний виклик: `GET {VIS_BASE_URL}/api/v1/vin/{VIN}?lang=fr`
- Ті самі заголовки та парсинг відповіді, що й у `resolvePlate()`

#### Структура VISVehicle

```typescript
interface VISVehicle {
  kTypeNumber: number;
  carName: string;
  mfrName: string;
  firstCountry: string;
}
```

> **Примітка:** поле `ktype` з сирої відповіді VIS маппується на `kTypeNumber`.
> Сире поле називається `ktype` (нижній регістр), не `kTypeNumber`.

---

### 15. Оновлення TecDoc клієнта — `lib/tecdoc.ts`

#### Додано: `getVehicleDetails(kTypeNumber)`

Отримує розширені технічні дані автомобіля через `getLinkageTargets`.

```typescript
export async function getVehicleDetails(kTypeNumber: number): Promise<VehicleDetails | null>
```

Завжди обгорнуто в `try/catch` — повертає `null` при будь-якій помилці (некритично).

> **Примітка:** початковий формат запиту був зламаний (`articleCountry`, `linkageTargetIds` як масив).
> Виправлено в червні 2026 — див. §32 для точного формату та виправлень назв полів.

```typescript
interface VehicleDetails {
  mfrName: string;
  vehicleModelSeriesName: string;
  description: string;            // e.g. "C 200 CDI (204.001)"
  constructionIntervalFrom: string;
  constructionIntervalTo: string;
  powerKw: number;
  powerHp: number;
  cylinderCapacityCcm: number;
  cylinderCapacityLiter: number;
  cylinders: number;
  valves: number | null;
  fuelType: string;               // додано червень 2026
  engineType: string;
  bodyStyle: string;              // нормалізовано через normalizeBodyStyle() → французькі мітки
  driveType: string;
  engineCode: string;
}
```

#### Виправлено: маппінг `oemNumbers`

Раніше `oemNumbers` ніколи не витягувався з сирої відповіді API.
Тепер повністю маппується в `getArticlesByVehicle()`:

```typescript
interface RawOemNumber {
  articleNumber: string;
  brandName?: string;
  mfrName?: string;
}

// In the .map() transform:
oemNumbers: (a.oemNumbers ?? []).map(o => ({
  articleNumber: o.articleNumber,
  brandName: o.brandName ?? o.mfrName,
})),
```

#### Виправлено: формат запиту `getLinkageTargets`

> **Застаріло — див. §32 для остаточного формату.** Формат нижче був проміжним виправленням;
> він все ще викликав `400 "Field 'country' must be not null"`.
> Фінальне виправлення використовує `linkageTargetCountry` + `linkageTargetIds: { type, id }`.

```typescript
// Проміжний формат (все ще зламаний):
linkageTargetIds: [{ linkageTargetId: 108006, linkageTargetType: 'P' }]

// Фінальний робочий формат (§32):
linkageTargetCountry: 'fr',
linkageTargetIds: { type: 'P', id: kTypeNumber },
includeAllFacets: true,
```

---

### 16. Пошук на головній сторінці — `components/home/home-inner.tsx`

#### PlateSearch

Викликає `POST /api/search/results` з `{ type: "plate", q: plate }`.
Зберігає відповідь у `sessionStorage` під ключем з міткою часу, потім переходить:

```
/search/results?type=plate&q=DR-860-EY&key=search_1717000000000
```

Сторінка результатів зчитує ключ при монтуванні, миттєво гідрується без другого API-виклику,
потім видаляє ключ зі сховища.

#### VinSearch

Повністю функціональний компонент пошуку за VIN:

- Валідація вводу: `/^[A-HJ-NPR-Z0-9]{17}$/i`
- Лічильник символів відображається при вводі 1–16 символів
- Бурштинова рамка при неповній довжині
- Кнопка відправки вимкнена до введення повного VIN
- Той самий шаблон sessionStorage + редирект, що й пошук за номером

---

### 17. Уніфікована сторінка результатів — `app/search/results/page.tsx`

#### URL-параметри

| Параметр | Значення | Опис |
|----------|----------|------|
| `type` | `plate` \| `vin` \| `ktype` | Метод пошуку |
| `q` | string | Значення пошуку |
| `key` | string | Необов'язковий ключ sessionStorage для миттєвої гідрації |

#### Маршрутизація: редирект номерного знака

`app/search/plate/page.tsx` тепер є серверним компонентом редиректу:

```typescript
export default async function PlateRedirectPage({ searchParams }) {
  const params = await searchParams;
  redirect(`/search/results?type=plate&q=${params.plate ?? ""}&key=${params.key ?? ""}`);
}
```

Старі закладки та зовнішні посилання на `/search/plate?plate=XX-XXX-XX` автоматично перенаправляються.

#### Вибір кількох автомобілів

Коли VIS повертає більше одного збігу (той самий номер зареєстрований на кілька кузовів),
сторінка показує смугу вибору. Кожна кнопка переходить на `/search/results?type=ktype&q={kTypeNumber}`.

#### Картка інформації про автомобіль

Картка, що згортається, з усіма доступними полями `VehicleDetails`:
Роки · Потужність · Об'єм · Циліндри · Клапани · Двигун · Кузов · Трансмісія · Код двигуна · kType TecDoc.

На мобільних пристроях рядки деталей приховані за кнопкою "Voir détails" для економії місця.

---

### 18. Подвійна система фільтрації за категоріями

Це найвагоміша UX-функція. Бічна панель і фільтрація складу використовують два абсолютно різних джерела даних залежно від активної вкладки.

#### Система 1 — вкладка "En stock": фільтрація за categoryId в БД

Кожен `Product` у базі даних має `categoryId` (FK до таблиці `Category`).
При виборі категорії БД у бічній панелі результати складу фільтруються на стороні клієнта:

```typescript
displayedStock = baseStockResults.filter(p => activeDbCategoryIds.includes(p.categoryId));
```

**API-виклик не робиться.** Повний набір результатів складу (`baseStockResults`) завантажується один раз при початковому завантаженні сторінки і ніколи не перезаписується.

`activeDbCategoryIds` отримується з вибраного батька + всіх його дочірніх елементів:

```typescript
// Selecting "Filtration" (id: 35, children: [36,37,38,39,103,67,68])
// shows all products with categoryId in [35, 36, 37, 38, 39, 103, 67, 68]

// Selecting child "Filtres à huiles" (id: 39)
// shows only products with categoryId === 39
```

#### Система 2 — вкладка "À commander": фільтрація за assemblyGroupNodeId TecDoc

При виборі категорії TecDoc робиться новий виклик `POST /api/search/results`
з `assemblyGroupNodeId`. Результати каталогу оновлюються; результати складу зберігаються
з `baseStockResults`.

#### Зв'язок двох систем — зелені бейджи складу

У бічній панелі "À commander" кожна дочірня група збірки TecDoc, яка маппується на категорію БД,
показує зелений бейдж з живою кількістю на складі:

```
Filtre à huile  [39]  [4 en stock]
                       ↑ клік перемикає на вкладку "En stock"
                         відфільтровано за categoryId=39 (Filtres à huiles)
```

Маппінг вирішується через `TECDOC_TO_DB_CATEGORY[assemblyGroupName]`, потім
`baseStockResults.filter(p => p.categoryId === dbCatId).length`.

#### Архітектура стану

```typescript
// TecDoc (catalog) sidebar
activeTecDocNodeId: number | null      // selected TecDoc node
expandedTecDocGroups: Set<string>      // expanded group names

// DB (stock) sidebar
activeDbParentId: number | null        // selected DB parent category
activeDbChildId: number | null         // selected DB child category (null = all children)
expandedDbGroups: Set<number>          // expanded DB parent IDs

// Derived
activeDbCategoryIds: number[]          // parent + children IDs for filter
displayedStock: StockProduct[]         // baseStockResults filtered by activeDbCategoryIds
dbStockCounts: Record<number, number>  // count per DB category ID
```

---

### 19. Мапа категорій TecDoc — `lib/tecdoc-category-map.ts`

Три експорти, що використовуються по всьому фронтенду:

#### `TECDOC_TO_DB_CATEGORY`

Маппінг ~230 рядків `assemblyGroupName` TecDoc на `categoryId` БД:

```typescript
export const TECDOC_TO_DB_CATEGORY: Record<string, number> = {
  "Filtre à air":                 36,   // DB: Filtres à air
  "Disque de frein":              50,   // DB: Disques de frein
  "Plaquette de frein":           49,   // DB: Plaquettes de frein
  "Étrier de frein":              51,   // DB: Etrier de frein
  "Amortisseurs":                116,   // DB: Amortisseur
  "Boîte de vitesses":            62,   // DB: Embrayage & BV
  "Turbocompresseur":            112,   // DB: Composants admission
  // ... ~220 more entries
};
```

#### `DB_CATEGORY_NAMES`

Зрозуміла французька мітка для кожного `categoryId` БД (92 записи):

```typescript
export const DB_CATEGORY_NAMES: Record<number, string> = {
  35:  "Filtration",
  36:  "Filtres à air",
  48:  "Freinage",
  // ...
};
```

#### `DB_PARENT_CATEGORIES`

14 батьківських категорій з ID дочірніх — керує деревом бічної панелі складу:

```typescript
export const DB_PARENT_CATEGORIES = [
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
];
```

Бічна панель каталогу використовує ту саму структуру для групування 316 унікальних груп збірки TecDoc
у ці 14 батьківських кошиків (+ "Autres" для немаппованих груп).

---

### 20. Компоненти бічної панелі

#### `StockSidebar` (вкладка складу)

- Джерело: `DB_PARENT_CATEGORIES`
- Показує тільки батьків з `dbStockCounts[parent.id] > 0`
- Клік на батьківський → фільтрувати всі товари батьківського + дочірніх
- Клік на дочірній → фільтрувати тільки товари цього дочірнього
- Стрілка розгорнути/згорнути в кожному рядку батьківського
- Дочірні елементи приховані, якщо кількість = 0

#### `CatalogSidebar` (вкладка каталогу)

- Джерело: `assemblyGroups` TecDoc з API, дедупліковані та згруповані через `buildTecDocGrouped()`
- За замовчуванням показує 10 груп, кнопка "Voir N catégories supplémentaires"
- Клік на дочірній → `POST /api/search/results` з `assemblyGroupNodeId`, автоматично перемикається на вкладку каталогу
- Зелений бейдж `X en stock` на будь-якому дочірньому, що маппується на категорію БД з наявністю > 0
- Клік на бейдж перемикає на вкладку складу з фільтром за цією категорією БД

#### Обгортка `DualSidebar`

```typescript
function DualSidebar(props: SidebarProps) {
  if (props.activeTab === "stock") return <StockSidebar ... />;
  return <CatalogSidebar ... />;
}
```

Той самий `DualSidebar` використовується як для десктопного `<aside>`, так і для мобільного нижнього листа.

#### Мобільний нижній лист

- Тригер: кнопка "Filtrer par catégorie" (тільки на `md:hidden`)
- Оверлей: `fixed inset-0 bg-black/40` — клік поза закриває
- Панель: `absolute bottom-0 ... rounded-t-2xl max-h-[78vh]`
- Заголовок змінює мітку: "Filtrer par catégorie" (склад) vs "Filtrer par pièce" (каталог)

---

### 21. Змінні середовища — повний довідник

```env
# TecDoc Pegasus 3.0
TECDOC_API_KEY=your_key
TECDOC_PROVIDER_ID=your_numeric_provider_id
TECDOC_BASE_URL=https://webservice.tecalliance.services/pegasus-3-0

# VIS (Vehicle Identification Service)
VIS_BASE_URL=https://vehicle-identification.tecalliance.services
VIS_API_KEY=your_vis_key
VIS_PROVIDER_ID=your_vis_provider_id

# Set to "true" to use mock data (kType 108006, Mercedes C S205) without calling VIS
VIS_MOCK=true

# Database
DATABASE_URL=postgresql://partsline:partsline@localhost:5432/partsline

# S3 / MinIO
S3_BUCKET=partsline
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY=minioadmin
S3_SECRET_KEY=minioadmin
S3_REGION=us-east-1
```

---

### 22. Відомі обмеження (тестові / sandbox акаунти)

| Обмеження | Причина | Обхідне рішення |
|-----------|---------|-----------------|
| `getVehicleDetails()` може повертати `null` для деяких kType | Неповні дані sandbox — повертає `null` коректно | Картка автомобіля все одно показує дані VIS (марка, модель) |
| `oemNumbers` порожній для деяких автомобілів | TecDoc sandbox повертає обмежені OEM-дані | Fallback складу: якщо 0 OEM-збігів → показати всі товари на складі (§28) |
| VIS повертає kType 108006 (Mercedes) для будь-якого номера | Активний `VIS_MOCK=true` | Перейти на `VIS_MOCK=false` з реальними credentials VIS |
| `getAssemblyGroupFacets` може повертати 400 для деяких kType | Обмеження scope акаунта provider | Обгорнуто в `.catch(() => [])` — бічна панель прихована якщо порожня |
| Тільки 7–9 марок у sandbox TecDoc | Оціночний акаунт TecAlliance | Потрібна повна підписка для доступу до всіх марок (§26) |

---

### 23. Повний користувацький флоу (поточний стан)

```
Головна сторінка
  ├── Вкладка "Par immatriculation"
  │     └── Введіть номер (наприклад DR-860-EY) + країна (FR)
  │           └── POST /api/search/results { type:"plate", q:"DR-860-EY" }
  │                 ├── VIS → kType 108006 (MERCEDES-BENZ C S205)
  │                 ├── TecDoc → 1095 артикулів, 413 груп збірки
  │                 ├── Prisma → 14 знайдених товарів на складі з categoryId
  │                 └── sessionStorage + редирект
  │                       └── /search/results?type=plate&q=DR-860-EY&key=search_...
  │
  ├── Вкладка "Par VIN"
  │     └── Введіть 17-символьний VIN
  │           └── Той самий флоу з type:"vin"
  │
  └── Вкладка "Par référence/nom"
        └── /search?q=... (існуючий повнотекстовий пошук)


Сторінка результатів /search/results
  │
  ├── Картка інформації про авто (марка, модель, потужність, об'єм, код двигуна)
  │
  ├── [Вкладка "En stock"] ←─── активна за замовчуванням
  │     ├── Бічна панель: батьківські категорії БД з кількостями
  │     │     Filtration [8]
  │     │       ├ Filtres à huiles [4]
  │     │       ├ Filtre d'habitacle [2]
  │     │       ├ Filtres à air [1]
  │     │       └ Filtres à carburant [1]
  │     │     Freinage [3]
  │     │       ├ Kit réparation étrier [2]
  │     │       └ Plaquettes de frein [1]
  │     │     Électricité [3]
  │     │       └ Capteurs & relais [3]
  │     │
  │     └── Сітка товарів (зелені картки, бейдж наявності, ціна, "Voir le produit")
  │
  └── [Вкладка "À commander"]
        ├── Бічна панель: групи TecDoc (вирівняні з батьками БД)
        │     Freinage → Disque de frein [17], Plaquette de frein [21] [1 en stock] ←── бейдж
        │     Filtration → Filtre à huile [39] [4 en stock], Filtre à air [10]
        │     ...
        │
        └── Сітка каталогу (сині картки, референс артикула, виробник, "Commander")
```

---

### 24. Додавання нових маппінгів TecDoc → DB категорій

Коли назва групи збірки TecDoc не знайдена та потрапляє в "Autres":

1. Знайдіть назву TecDoc у відповіді API (перевірте `assemblyGroups` у JSON)
2. Знайдіть відповідну категорію БД через:
   ```sql
   SELECT id, name, slug FROM "Category" WHERE name ILIKE '%keyword%';
   ```
3. Додайте запис у `lib/tecdoc-category-map.ts`:
   ```typescript
   "Exact TecDoc assemblyGroupName": dbCategoryId,
   ```
4. Якщо категорія БД є дочірньою нового батька, якого немає в `DB_PARENT_CATEGORIES`, додайте батька.

Зміни API не потрібні — маппінг суто клієнтський у `buildTecDocGrouped()`.

---

### 25. VIS Mock режим

Встановіть `VIS_MOCK=true` у `.env`, щоб повністю обійти реальний VIS API під час розробки.
Це дозволяє уникнути витрачання квоти sandbox у 100 кліків при кожному перезавантаженні.

```env
VIS_MOCK=true
```

Коли mock-режим активний, **будь-який** введений номер або VIN повертає той самий жорстко закодований автомобіль.
Три тестових номери були перевірені проти реального VIS API і використовуються як референс:

| Номер | kTypeNumber | Автомобіль |
|-------|-------------|------------|
| `AA-229-TQ` | 23486 | RENAULT TWINGO II (CN0_) |
| `DR-860-EY` | 108006 | MERCEDES-BENZ C (S205) |
| `DB-925-NC` | 32161 | PEUGEOT 308 II (L3_, L8_) |

Mock завжди повертає kType **108006** (Mercedes C S205), тому що цей автомобіль повертає
повні OEM-номери з TecDoc, що робить його найкориснішим для наскрізного тестування
логіки зіставлення зі складом.

Перейдіть на `VIS_MOCK=false` (або видаліть змінну) при використанні реальних credentials або
тестуванні точності розшифровки номерів.

---

### 26. Обмеження тестового акаунта TecDoc

Поточний акаунт TecDoc є **sandbox / оціночним акаунтом** наданим TecAlliance.
Наступні обмеження діють до отримання повного продакшн-доступу.

#### Марки доступні в sandbox

Тільки 7 марок повертають дані артикулів. Будь-який автомобіль поза цими марками повертає 0 артикулів:

| Марка | Примітки |
|-------|----------|
| FAST | Оригінальна марка sandbox |
| FEBI BILSTEIN | Оригінальна марка sandbox |
| METZGER | Оригінальна марка sandbox |
| JP GROUP | Оригінальна марка sandbox |
| VIKA | Оригінальна марка sandbox |
| OREX | Оригінальна марка sandbox |
| HERTH+BUSS ELPARTS | Оригінальна марка sandbox |
| BOSCH | Додано червень 2026 — підтверджено Youcef Bensid — повертає OEM-номери, використовується для тестів зіставлення |
| SKF | Додано червень 2026 — підтверджено Youcef Bensid — підшипники, підвіска |

Будь-який інший виробник (MANN-FILTER, BREMBO, VALEO, NGK, CONTINENTAL тощо) не з'явиться в результатах,
навіть якщо TecDoc перераховує їх для автомобіля.

#### Квота VIS API

- **100 кліків** загалом на sandbox-ключ
- **Закінчується: наприкінці червня 2026** — credentials стають недійсними після цієї дати
- Використовуйте `VIS_MOCK=true` під час розробки для збереження квоти

#### `getLinkageTargets` — стан

`getVehicleDetails()` викликає `getLinkageTargets` всередині. Виклик вимагає поле `country`.
Проблема: початковий формат запиту використовував неправильні назви полів:

```
400 Bad Request — Field 'country' must be not null
```

**Виправлено в червні 2026** — детальніше в §32. `getVehicleDetails()` тепер повністю функціонує
з правильним форматом `linkageTargetCountry`.

#### `assemblyGroupFacets` для деяких kType

Певні kType повертають 0 груп збірки на sandbox. Це обмеження доступу до даних,
а не баг коду. Бічна панель просто не рендериться, коли `assemblyGroups` порожній.

---

### 27. Синхронізація локальної DB з DigitalOcean

Для синхронізації продакшн-даних (товари, категорії, склад) у локальний Docker PostgreSQL
для реалістичного тестування:

#### 1. Експорт з DigitalOcean

```bash
# On DigitalOcean managed database (via their dashboard → Connection string)
psql "postgresql://user:pass@host:port/partsline?sslmode=require" \
  -c "\COPY \"Product\" TO '/tmp/products.csv' WITH (FORMAT CSV, HEADER)"

psql "postgresql://user:pass@host:port/partsline?sslmode=require" \
  -c "\COPY \"Category\" TO '/tmp/categories.csv' WITH (FORMAT CSV, HEADER)"

psql "postgresql://user:pass@host:port/partsline?sslmode=require" \
  -c "\COPY \"ProductImage\" TO '/tmp/images.csv' WITH (FORMAT CSV, HEADER)"
```

#### 2. Імпорт у локальний Docker

```bash
# Truncate in FK-safe order first
psql "postgresql://partsline:partsline@localhost:5432/partsline" \
  -c "TRUNCATE \"ProductImage\", \"Product\", \"Category\" RESTART IDENTITY CASCADE;"

# Import
psql "postgresql://partsline:partsline@localhost:5432/partsline" \
  -c "\COPY \"Category\" FROM '/tmp/categories.csv' WITH (FORMAT CSV, HEADER)"

psql "postgresql://partsline:partsline@localhost:5432/partsline" \
  -c "\COPY \"Product\" FROM '/tmp/products.csv' WITH (FORMAT CSV, HEADER)"

psql "postgresql://partsline:partsline@localhost:5432/partsline" \
  -c "\COPY \"ProductImage\" FROM '/tmp/images.csv' WITH (FORMAT CSV, HEADER)"
```

#### 3. Перевірка

```bash
psql "postgresql://partsline:partsline@localhost:5432/partsline" \
  -c "SELECT COUNT(*) FROM \"Product\"; SELECT COUNT(*) FROM \"Category\";"
```

> **Примітка:** зображення товарів вказують на URL S3/MinIO. При повністю офлайн роботі зображення
> показуватимуть "Photo indisponible" — це не впливає на пошук або зіставлення зі складом.

---

### 28. Логіка fallback для складу

Коли OEM перехресне зіставлення повертає **0 знайдених товарів**, API повертається до
відображення **всіх товарів на складі** замість порожнього списку:

```typescript
// app/api/search/results/route.ts
stockResults = allStocked.filter(p => matchesOemSet(p, oemSet)).map(toStockProduct);

if (stockResults.length === 0) {
  // Fallback: show entire stock when no OEM match found
  stockResults = allStocked.map(toStockProduct);
}
```

**Чому це відбувається:**

- Sandbox-акаунт TecDoc не повертає `oemNumbers` для багатьох автомобілів/марок
- Без OEM-номерів зіставлення множин нічого не знаходить
- Показувати весь склад — краще UX ніж порожня вкладка "En stock"

**Коли буде видалено:**

Після активації повного продакшн-доступу TecDoc, `oemNumbers` буде заповнено для всіх марок.
Зіставлення зі складом повертатиме точні результати і fallback більше не спрацьовуватиме.

**Як виявити у логах:**

```
[POST /api/search/results] No OEM match — fallback to all stock { fallbackCount: 47 }
```

Якщо ви бачите цей лог у продакшні після активації продакшн-ключа — це означає,
що `sku`, `code` або `crossCode` товару не збігаються з жодним номером артикула TecDoc
для цього автомобіля. Це не баг, а реальна прогалина в даних.

---

### 29. Заплановані функції

Наступні функції сплановані, але ще не реалізовані, очікуючи або продакшн-доступу TecAlliance,
або внутрішньої пріоритизації.

#### ~~Пошук за маркою / моделлю / двигуном~~ ✅ ВИКОНАНО (див. §31)

#### ~~Повна технічна картка автомобіля~~ ✅ ВИКОНАНО (див. §32)

#### Бейдж "TecAlliance TecDoc Inside"

**Статус:** TODO — договірне зобов'язання.

Згідно з умовами TecAlliance, знак **TecDoc Inside** повинен відображатися в додатку
скрізь, де показуються дані TecDoc. Ресурси бейджа та правила розміщення
надаються TecAlliance після завершення укладення договору.

Рекомендоване місце: футер `app/search/results/page.tsx`, нижче сітки каталогу.

#### Деплой на DigitalOcean

**Статус:** готово до деплою — див. §30 для необхідних змінних середовища.

---

### 30. Деплой на DigitalOcean

При деплої на DigitalOcean App Platform додайте наступні змінні середовища
на панелі (Settings → App-Level Environment Variables):

| Змінна | Значення | Примітки |
|--------|----------|----------|
| `TECDOC_API_KEY` | `<від TecAlliance>` | Продакшн-ключ — відрізняється від sandbox |
| `TECDOC_PROVIDER_ID` | `<числовий ID>` | Надається TecAlliance при підписанні договору |
| `TECDOC_BASE_URL` | `https://webservice.tecalliance.services/pegasus-3-0` | Однаково для продакшну |
| `VIS_BASE_URL` | `https://vehicle-identification.tecalliance.services` | Однаково для продакшну |
| `VIS_API_KEY` | `<від TecAlliance>` | Продакшн-ключ VIS |
| `VIS_PROVIDER_ID` | `<числовий ID>` | ID провайдера VIS |
| `VIS_MOCK` | `false` | **Обов'язково `false` в продакшні** |

> **Важливо:** не встановлюйте `VIS_MOCK=true` в продакшні. Це призведе до того, що кожен пошук
> повертатиме той самий Mercedes C S205 незалежно від введеного номера.

Всі інші змінні (`DATABASE_URL`, `S3_*`, `NEXTAUTH_*` тощо) відповідають існуючій
конфігурації деплою DigitalOcean і не зачіпаються інтеграцією TecDoc.

---

## Оновлення: каскадний пошук, виправлення деталей авто, маппінг категорій та дизайн (червень 2026)

---

### 31. Каскадний пошук за автомобілем — вкладка "Par véhicule"

Компонент `VehicleSearch` у `components/home/home-inner.tsx` тепер повністю підключений
до трьох нових API-маршрутів TecDoc. Користувачі можуть вибирати марку → серію моделей → варіант двигуна
і переходити на уніфіковану сторінку результатів.

#### Нові API-маршрути

| Маршрут | Метод | Опис |
|---------|-------|------|
| `/api/vehicles/makes` | GET | Повертає всі марки (~1171) з mfrFacets TecDoc |
| `/api/vehicles/models?mfrId=X` | GET | Повертає всі серії моделей для марки (авто-пагінація) |
| `/api/vehicles/engines?mfrId=X&modelSeriesId=Y` | GET | Повертає варіанти двигунів для моделі |

#### `getMakes()` — `lib/tecdoc.ts`

Викликає `getLinkageTargets` з `includeMfrFacets: true` і `perPage: 0` для отримання
фасети виробників без завантаження записів автомобілів.

```typescript
getLinkageTargets: {
  linkageTargetCountry: 'fr',
  lang: 'fr',
  provider: providerId,
  perPage: 0,
  includeMfrFacets: true,
}
```

**Важливо:** `mfrFacets` у відповіді — це об'єкт `{ total: N, counts: [...] }`,
**а не** простий масив. Список марок знаходиться в `mfrFacets.counts`.

```typescript
const counts = Array.isArray(raw.mfrFacets)
  ? raw.mfrFacets
  : (raw.mfrFacets as { counts?: Array<...> })?.counts ?? [];
```

Повертає ~1171 марку, відсортовану від А до Я.

#### `getModelSeries(mfrId)` — `lib/tecdoc.ts`

Отримує `linkageTargetType: 'S'` (серії моделей) для вказаного `mfrId`. TecDoc обмежує
`perPage` до **100**, тому функція автоматично пагінує через `Promise.all`:

```typescript
getLinkageTargets: {
  linkageTargetCountry: 'fr',
  lang: 'fr',
  provider: providerId,
  linkageTargetType: 'S',
  mfrIds: mfrId,
  perPage: 100,
  page,      // fetches page 1 first, then remaining pages in parallel
}
```

**Виправлення маппінгу полів** (TecDoc повертає інші назви, ніж задокументовано):

| Очікувалось (неправильно) | Реальне поле у відповіді TecDoc |
|--------------------------|----------------------------------|
| `vehicleModelSeriesId` | `linkageTargetId` |
| `vehicleModelSeriesName` | `description` |

Використання `vehicleModelSeriesId` призводить до `NaN` ID — вибір моделі начебто працював
візуально, але встановлював `selectedModelSeriesId = NaN` (falsy), тримаючи Motorisation вимкненою.

Приклад: MERCEDES-BENZ повертає **306** серій моделей на 4 сторінках.

#### `getEngines(mfrId, vehicleModelSeriesId)` — `lib/tecdoc.ts`

Отримує `linkageTargetType: 'P'` (легкові авто), відфільтровані за маркою + серією моделей.
`vehicleModelSeriesId`, що передається тут, — це `linkageTargetId` з відповіді типу "S".

```typescript
getLinkageTargets: {
  linkageTargetCountry: 'fr',
  lang: 'fr',
  provider: providerId,
  linkageTargetType: 'P',
  mfrIds: mfrId,
  vehicleModelSeriesIds: vehicleModelSeriesId,
  perPage: 100,
}
```

**Виправлення маппінгу полів:**

| Очікувалось (неправильно) | Реальне поле у відповіді TecDoc |
|--------------------------|----------------------------------|
| `constructionIntervalFrom` | `beginYearMonth` |
| `constructionIntervalTo` | `endYearMonth` |
| `powerKw` | `kiloWattsFrom` |
| `powerHp` | `horsePowerFrom` |
| `cylinderCapacityCcm` | `capacityCC` |

Результати відсортовані: **Diesel → Essence → Hybride → Électrique → Autre**, потім за `powerKw`
за зростанням у кожній групі пального.

#### Випадаючий список Motorisation — `<optgroup>` за типом пального

`<select>` Motorisation групує варіанти за пальним через HTML `<optgroup>`:

```tsx
{['Diesel', 'Essence', 'Hybride', 'Électrique', 'Autre'].map(fuelGroup => {
  const group = engines.filter(e => { /* fuel type matching */ });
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

Порожні групи не рендеряться. Відображаються тільки групи з хоча б одним двигуном.

#### Флоу відправки форми

При відправці форми `VehicleSearch` робить POST на `/api/search/results` з
`{ type: 'ktype', q: String(selectedKType) }` — той самий уніфікований endpoint, що й
пошук за номером та VIN. Користувач потрапляє на ту саму сторінку результатів з повною
фільтрацією каталогу та складу.

---

### 32. Виправлення Vehicle Details — `getVehicleDetails()`

`getVehicleDetails()` у `lib/tecdoc.ts` була переписана для використання правильного
формату запиту TecAlliance Pegasus 3.0 (підтверджено підтримкою TecAlliance).

#### Старий формат (зламаний)

```typescript
getLinkageTargets: {
  articleCountry: 'FR',       // wrong field name
  linkageTargetIds: [         // wrong: array of typed objects
    { linkageTargetId: kTypeNumber, linkageTargetType: 'P' }
  ],
  includeAll: true,           // wrong flag name
}
```

Це викликало `400 Bad Request: Field 'country' must be not null`.

#### Правильний формат

```typescript
getLinkageTargets: {
  linkageTargetCountry: 'fr',   // correct field name
  lang: 'fr',
  provider: providerId,
  linkageTargetIds: {            // object, not array
    type: 'P',
    id: kTypeNumber,
  },
  includeAllFacets: true,        // correct flag name
}
```

#### Маппінг полів (всі виправлено)

| Поле інтерфейсу | Поле у відповіді TecDoc |
|-----------------|-------------------------|
| `constructionIntervalFrom` | `beginYearMonth` |
| `constructionIntervalTo` | `endYearMonth` |
| `powerKw` | `kiloWattsFrom` |
| `powerHp` | `horsePowerFrom` |
| `cylinderCapacityCcm` | `capacityCC` |
| `cylinderCapacityLiter` | `capacityLiters` |
| `fuelType` | `fuelType` (прямо) |
| `engineCode` | `engines[0].code` (вкладено) |

Додано `fuelType: string` до інтерфейсу `VehicleDetails`.

#### Нормалізація типу кузова

Сирі значення `bodyStyle` від TecDoc — це англійські/німецькі технічні терміни. Функція
`normalizeBodyStyle()` маппує їх на зрозумілі французькі мітки:

```typescript
const BODY_STYLE_MAP: Record<string, string> = {
  'T-Model':    'Break',
  'Combi':      'Break',
  'Estate':     'Break',
  'Saloon':     'Berline',
  'Sedan':      'Berline',
  'Hatchback':  'Hayon',
  'Coupe':      'Coupé',
  'Cabriolet':  'Cabriolet',
  'Convertible':'Cabriolet',
  'SUV':        'SUV',
  'Crossover':  'SUV',
  'MPV':        'Monospace',
  'Van':        'Utilitaire',
  'Pickup':     'Pick-up',
};
```

Значення, яких немає в маппінгу, передаються без змін.

#### Поля, що відображаються у VehicleInfoBlock

Картка інформації про автомобіль на сторінці результатів показує всі доступні поля:
Роки · Потужність (кВт/к.с.) · Об'єм (см³/л) · Циліндри/Клапани ·
Пальне · Кузов · Трансмісія · Код двигуна · kType TecDoc.

---

### 33. Покращення маппінгу категорій

#### 153 нові записи в `TECDOC_TO_DB_CATEGORY`

**До:** ~207 записів — великий кошик "Autres" що захоплює ~1452 немаппованих груп TecDoc.

**Після:** 360 записів — "Autres" зведено практично до нуля для тестового автомобіля.

Нові маппінги додано по всіх батьківських секціях:

| Секція | Приклади нових маппінгів |
|--------|--------------------------|
| Суміш повітря/палива | Інжектор, Паливний насос, Рампа форсунок HP |
| Охолодження | Радіатор опалення, Розширювальний бачок, Термостат |
| Вихлоп | Каталізатор, Фільтр сажі, Глушник |
| Фари / Освітлення | Фара, Задній ліхтар, Лампа |
| Зовнішній кузов | Бампер, Крило, Капот, Скло |
| Замки | Замок, Ручка дверей, Личинка |
| Пасивна безпека | Подушка безпеки, Ремінь безпеки |
| Комфорт салону | Склопідіймач, Дзеркало, Килимок |

Для додавання нових маппінгів, коли група потрапляє в "Autres", див. §24.

#### `cachedTotal` — виправлення лічильника бічної панелі

**Баг:** бейдж "Toutes catégories" в бічній панелі каталогу показував **4526**
(сума всіх кількостей фасет груп збірки) замість **1095** (реальних артикулів для автомобіля).

**Причина:** `totalFromTecDoc` в стані сторінки результатів перезаписувався кожного разу,
коли API-виклик з фільтром категорії повертав менше `totalMatchingArticles`.

**Виправлення:** стан `cachedTotal` встановлюється один раз при початковому завантаженні і ніколи не перезаписується:

```typescript
// Set once on first successful load
if (cachedTotal === null) setCachedTotal(result.totalFromTecDoc);

// Sidebar always reads cachedTotal, not result.totalFromTecDoc
<CatalogSidebar total={cachedTotal} ... />
```

#### Мітка вкладки з активним фільтром

Коли фільтр категорії активний, кнопка активної вкладки показує і кількість,
**і** поточну назву категорії:

```
À commander [243] • Filtre d'habitacle
```

Коли фільтр неактивний, показує загальну кількість:

```
À commander [1095]
```

---

### 34. Оновлення дизайну

#### Синхронізація з upstream — petro-alksv1991/partsline

Злито 68 файлів з `upstream/main` (гілка Петра). Це додало нову чорну дизайн-систему,
оновлені вигляди гаража/майстерні, компонент `SearchAutocomplete`,
`CategorySidebar` та поле `price` у `RepairOrder`.

Злиття виконано через:

```bash
git remote add upstream https://github.com/petro-alksv1991/partsline
git fetch upstream
git merge upstream/main
```

Конфлікти вирішено: `tsconfig.tsbuildinfo` (залишено `--theirs`).

#### Жовтий Partsline — `#FFE208`

Всі зелені акцентні кольори в `app/search/results/page.tsx` замінено на жовтий Partsline `#FFE208`:

- Фон активної кнопки вкладки
- Фон бейджа наявності
- Лічильники "En stock"
- Зелений → жовтий по всьому UI результатів

Картки складу використовують білий фон. Жовтий `#FFE208` використовується для бейджів та
елементів заклику до дії.

#### CatalogArticleCard — SVG-заглушка автомобіля

Компонент `CatalogArticleCard` тепер показує іконку SVG-автомобіля, коли `imageUrl`
від TecDoc відсутній, замінюючи попередній текст "Photo indisponible".

---

### 35. Реалізовані функції

✅ **Пошук за номерним знаком** — підтримка кількох країн (FR, PL, UA, DE, ES, IT)
✅ **Пошук за VIN** — валідація 17 символів, та сама уніфікована сторінка результатів
✅ **Інтеграція каталогу TecDoc** — 1095+ артикулів на автомобіль
✅ **Ідентифікація автомобіля** — VIS номер/VIN → kTypeNumber
✅ **Перехресне зіставлення OEM зі складом** — зіставлення OEM-референсів з Product DB
✅ **Адаптивна сторінка результатів** — подвійна вкладка (В наявності / На замовлення)
✅ **Подвійна бічна панель категорій** — categoryId БД (склад) + nodeId TecDoc (каталог)
✅ **360+ маппінгів TecDoc → DB категорій** — "Autres" практично нуль
✅ **Каскадний пошук за автомобілем** — Марка → Модель (всі 306 для Mercedes) → Двигун з групуванням за пальним
✅ **Повна технічна картка автомобіля** — роки, потужність (кВт/к.с.), об'єм, код двигуна, пальне, кузов, привод
✅ **Виправлення лічильника каталогу** — "Toutes catégories" завжди показує загальну кількість для авто (не роздуту суму)
✅ **Заглушка зображення** — іконка SVG-автомобіля замість тексту
✅ **Жовтий дизайн Partsline** — `#FFE208` замінює зелений по всьому UI результатів
✅ **Optgroup для Motorisation** — згруповано за Diesel / Essence / Hybride / Électrique

---

### 36. Відомі особливості API TecDoc

Виявлено через логування сирих відповідей — відрізняються від офіційної документації.

| Функція | Проблема | Правильний підхід |
|---------|----------|-------------------|
| `getMakes()` | `mfrFacets` — це `{ total, counts: [] }`, а не простий масив | Читати `.counts`, а не кореневе значення |
| `getModelSeries()` | Поле — `linkageTargetId`, а не `vehicleModelSeriesId` | Маппувати `t.linkageTargetId` |
| `getModelSeries()` | `perPage` обмежено 100 — авто-пагінувати для отримання всіх результатів | Завантажити сторінку 1, прочитати `total`, `Promise.all` для решти сторінок |
| `getEngines()` | Поля потужності — `kiloWattsFrom` / `horsePowerFrom`, а не `powerKw` / `powerHp` | Використовувати реальні назви полів TecDoc |
| `getEngines()` | Об'єм — `capacityCC`, а не `cylinderCapacityCcm` | Використовувати `t.capacityCC` |
| `getEngines()` | Дати — `beginYearMonth` / `endYearMonth`, а не `constructionIntervalFrom/To` | Використовувати `t.beginYearMonth` |
| `getVehicleDetails()` | Старий формат з `articleCountry` + масив `linkageTargetIds` → `400 "Field 'country' must be not null"` | Використовувати `linkageTargetCountry` + об'єкт `{ type, id }` |
| `getModelSeries()` | Використання `lgeTargetCountry` (друкарська помилка зі специфікації) → та сама помилка `400` | Правильне поле — `linkageTargetCountry` |

---
