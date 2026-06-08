# Partsline — Documentation technique

> **Dernière mise à jour :** juin 2026 — intégration TecDoc complète

---

## État actuel du projet

### Ce qui fonctionne en production

| Fonctionnalité | Fichier principal | Statut |
|---|---|---|
| Recherche par plaque (FR/PL/UA/DE/ES/IT) | `app/api/search/results/route.ts` | ✅ |
| Recherche par VIN (17 caractères) | `lib/vis.ts → resolveVin()` | ✅ |
| Recherche par véhicule (Marque → Modèle → Moteur) | `components/home/home-inner.tsx → VehicleSearch` | ✅ |
| Catalogue TecDoc (1095+ pièces/véhicule) | `lib/tecdoc.ts → getArticlesByVehicle()` | ✅ |
| Fiche technique véhicule (puissance, cylindrée, code moteur) | `lib/tecdoc.ts → getVehicleDetails()` | ✅ |
| Filtrage dual sidebar (stock DB + catalogue TecDoc) | `app/search/results/page.tsx` | ✅ |
| 360+ mappings TecDoc → catégories DB | `lib/tecdoc-category-map.ts` | ✅ |
| Cross-matching OEM références stock | `app/api/search/results/route.ts` | ✅ |

### Ce qui reste à faire

| Tâche | Priorité |
|---|---|
| Badge "TecAlliance TecDoc Inside" (obligation contractuelle) | Haute |
| Déploiement DigitalOcean (vars d'env à configurer) | Haute |
| Clés production TecAlliance (sandbox expire fin juin 2026) | Critique |

### Credentials TecDoc — état sandbox

- **TecDoc API** : sandbox — 7 marques disponibles (FAST, FEBI, METZGER, JP GROUP, VIKA, OREX, BOSCH, SKF)
- **VIS API** : sandbox — quota 100 clicks, expire fin juin 2026. Utiliser `VIS_MOCK=true` en dev.
- **`getLinkageTargets`** : fonctionnel avec `linkageTargetCountry` (correctif appliqué — voir §32)

### Démarrage rapide

```bash
docker-compose up -d          # PostgreSQL + MinIO
npm install
npx prisma migrate dev
npm run dev                   # http://localhost:3000
```

`.env` minimum :
```env
TECDOC_API_KEY=...
TECDOC_PROVIDER_ID=25902
TECDOC_BASE_URL=https://webservice.tecalliance.services/pegasus-3-0
VIS_BASE_URL=https://vehicle-identification.tecalliance.services
VIS_MOCK=true
DATABASE_URL=postgresql://partsline:partsline@localhost:5432/partsline
```

---

## Table des matières

- [Setup Windows (ukrainien)](#setup)
- [Architecture TecDoc/VIS](#vehicle-parts-search-tecdoc-integration)
- [§1–11 — Implémentation initiale PlateSearch](#1-frontend-changes)
- [§12 — Refactor : architecture unifiée (plate/VIN/ktype)](#12-new-files-overview)
- [§13 — Endpoint unifié POST /api/search/results](#13-unified-api-endpoint--post-apisearchresults)
- [§14 — VIS : resolveVin()](#14-vis-updates--libvists)
- [§15 — TecDoc client : getVehicleDetails, oemNumbers](#15-tecdoc-client-updates--libtecdocts)
- [§16 — Homepage : PlateSearch, VinSearch](#16-homepage-search--componentshomehome-innertsx)
- [§17 — Page résultats unifiée](#17-unified-results-page--appsearchresultspagetsx)
- [§18 — Dual-system category filtering](#18-dual-system-category-filtering)
- [§19 — TecDoc category map](#19-tecdoc-category-map--libtecdoc-category-mapts)
- [§20 — Sidebar components](#20-sidebar-components)
- [§21 — Variables d'environnement](#21-environment-variables--full-reference)
- [§22 — Limitations sandbox](#22-known-limitations-test--sandbox-accounts)
- [§23 — User flow complet](#23-complete-user-flow-current-state)
- [§24 — Ajouter des mappings catégorie](#24-adding-new-tecdoc--db-category-mappings)
- [§25 — VIS Mock mode](#25-vis-mock-mode)
- [§26 — Limitations compte test TecDoc](#26-tecdoc-test-account-limitations)
- [§27 — Sync DB locale depuis DigitalOcean](#27-local-db-sync-from-digitalocean)
- [§28 — Stock fallback logic](#28-stock-fallback-logic)
- [§29 — Planned features](#29-planned-features)
- [§30 — Déploiement DigitalOcean](#30-digitalocean-deployment)
- **[§31 — Cascade vehicle search ← nouveau](#31-cascade-vehicle-search--par-véhicule-tab)**
- **[§32 — Vehicle details fix ← nouveau](#32-vehicle-details-fix--getvehicledetails)**
- **[§33 — Category mapping improvements ← nouveau](#33-category-mapping-improvements)**
- **[§34 — Design updates ← nouveau](#34-design-updates)**
- **[§35 — Features delivered ← à jour](#35-updated-features-delivered)**
- **[§36 — Known notes (API quirks) ← à lire en priorité](#36-known-notes-tecdoc-api-field-quirks)**

---

## Setup

Запуск проекту для windows.
1. Ставим dokcer
2. Ставим Node js 
3. Запуск docker-compose up -d
4. Перевірити docker ps
5. npm install
6. Прогнати Prisma міграції npx prisma migrate dev   або, якщо схеми вже згенеровані: npx prisma db push
7. Перевіряєш: npx prisma studio
8. Запустити Next.js npm run dev
9. Для збереження файлі використовується S3 сховище. Для дева можна використовувати minio ставиться докері. 
10. Як що перший раз піднімаєтьсяпроект потрібно зайти на 
    http://localhost:9001 і створити репозиторій  partsline. Для dev використовується partsline.
11. .env потрібно прописати доступ до БД.
12. .env потрібно прописати доступ до S3.

## Vehicle Parts Search (TecDoc Integration)

This project integrates the TecAlliance TecDoc Pegasus 3.0 API for spare parts lookup by license plate.

### Setup

Access credentials are provided by TecAlliance upon contract signature.
Add the following to your `.env`:

```env
TECDOC_API_KEY=your_key
TECDOC_PROVIDER_ID=your_provider_id
TECDOC_BASE_URL=https://webservice.tecalliance.services/pegasus-3-0
VIS_BASE_URL=https://vehicle-identification.tecalliance.services
```

### Architecture

The integration consists of three main components:

#### 1. VIS (Vehicle Identification Service) - `lib/vis.ts`
- Resolves license plates to vehicle information
- Supports multiple countries (FR, PL, UA, DE, ES, IT)
- Returns `kTypeNumber` (TecDoc vehicle identifier), make, model
- Authentication: X-Api-Key header + X-Provider header

#### 2. TecDoc API Client - `lib/tecdoc.ts`
- Fetches spare parts catalog for vehicles by kTypeNumber
- Two main functions:
  - `getArticlesByVehicle()` - Get articles/parts for a specific vehicle
  - `getAssemblyGroupFacets()` - Get category tree for filtering
- Default `linkageTargetType = 'P'` covers Passenger Cars + Motorcycles + LCV
- Returns article data: number, manufacturer, description, images

#### 3. Plate Search API Endpoint - `app/api/search/plate/route.ts`
- **POST /api/search/plate** - Full TecDoc flow
  - Request: `{ plate: string, country?: string, assemblyGroupNodeId?: number }`
  - Flow: License plate → VIS → kType → TecDoc articles → Stock cross-match
  - Response: Vehicle info + TecDoc articles with local stock availability
- **GET /api/search/plate?q=...** - Local product search (existing functionality)

### Frontend Implementation

#### Homepage Search Form - `components/home/home-inner.tsx`
- `PlateSearch` component with country selector
- Form submits to POST /api/search/plate
- Handles loading states and error messages
- Stores results in sessionStorage and redirects to results page

#### Results Page - `app/search/plate/page.tsx`
- Displays vehicle information (make, model, kType)
- Shows articles in two sections:
  - **En stock** - Parts available in local inventory (green badge)
  - **Autres pièces disponibles** - Parts orderable from TecDoc catalog
- Each article card shows: image, description, reference, manufacturer, stock quantity

### Usage Flow

1. User enters license plate on homepage (e.g., "AB-123-CD")
2. Frontend calls POST /api/search/plate
3. Backend:
   - Calls VIS API to resolve plate → vehicle kType
   - Calls TecDoc API to fetch articles for that kType
   - Queries local Product database for stock availability
   - Merges results: TecDoc catalog + local stock info
4. User sees results with stock availability badges

### Database Integration

The API cross-matches TecDoc article numbers with the local `Product` table:
- Matches on `Product.sku` field
- Checks `quantityStore` + `quantityStock` for availability
- Only considers active products (`isActive = true`)

### Legal & Compliance

> This integration is subject to the TecAlliance Terms & Conditions.
> TecDoc data must not be redistributed or used outside the scope of the signed agreement.
> The "TecAlliance TecDoc Inside" signet must be displayed in the application per contractual obligation.

---

## Implementation Changes - TecDoc Integration

This section documents all code changes made to implement the TecDoc plate search functionality. These modifications connect the existing TecDoc/VIS backend integration (`lib/vis.ts`, `lib/tecdoc.ts`) to the frontend.

### 1. Frontend Changes

#### `components/home/home-inner.tsx` (Lines 202-297)

**Modified:** `PlateSearch` component

**BEFORE:**
```typescript
function PlateSearch() {
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      {/* Form fields... */}
    </form>
  );
}
```

**AFTER:**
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

**Changes Made:**
- Added state management (`loading`, `error`)
- Implemented `onSubmit` handler with API call to `POST /api/search/plate`
- Added form validation
- Stores API results in sessionStorage with unique timestamp key
- Navigates to results page with parameters
- Added loading states to form inputs
- Added error message display

---

#### `app/search/plate/page.tsx` (NEW FILE - 258 lines)

**Created:** Complete results page component

**TypeScript Interfaces:**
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

**Main Component Features:**
- **Client-side component** using Next.js App Router
- **Dual-strategy data fetching:**
  1. **Fast path:** Tries sessionStorage first (instant display)
  2. **Fallback:** Re-fetches from API if sessionStorage empty (reliable)
- **State management:** `results`, `loading`, `error`
- **URL parameters:** Reads `plate` and `storageKey` from URL

**Data Fetching Logic (Lines 39-96):**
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

**UI Components:**
1. **Loading state:** "Chargement des résultats..." message
2. **Error state:** Red error box with "Retour à l'accueil" link
3. **Results display:**
   - Vehicle information (manufacturer, model, kType, total articles count)
   - Two sections:
     - "En stock" - Parts available locally (green badge with quantity)
     - "Autres pièces disponibles" - TecDoc catalog parts
   - Responsive grid layout (1/2/3 columns)
   - "Nouvelle recherche" button

**ArticleCard Component (Lines 211-257):**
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

### 2. Backend Changes

#### `app/api/search/plate/route.ts` (Lines 123-251)

**Modified:** `POST` endpoint - Full TecDoc integration flow

**Request Format:**
```typescript
{
  plate: string;              // e.g., "AA-229-TQ"
  country?: string;           // default: "FR"
  assemblyGroupNodeId?: number;
  page?: number;              // default: 1
  perPage?: number;           // default: 50
}
```

**Implementation Flow:**

**1. VIS API Integration (Lines 145-167):**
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

**2. TecDoc API Integration (Lines 169-195):**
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

**3. Database Stock Cross-Matching (Lines 197-225):**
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

**4. Response Merging (Lines 227-251):**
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

**Response Format:**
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

### 3. Files Modified Summary

| File | Type | Lines Modified | Description |
|------|------|----------------|-------------|
| `components/home/home-inner.tsx` | Modified | 202-297 | Added API integration to PlateSearch form |
| `app/search/plate/page.tsx` | Created | 1-258 | New results page with dual-fetch strategy |
| `app/api/search/plate/route.ts` | Modified | 123-251 | Added POST endpoint with TecDoc flow |
| `README.md` | Modified | 16-96 | Added TecDoc integration documentation |

---

### 4. Key Technical Decisions

**Why sessionStorage with fallback API re-fetch?**
- **Problem:** React Strict Mode in development causes `useEffect` to run twice, clearing sessionStorage on first mount
- **Solution:** Dual strategy ensures results always display:
  1. Try sessionStorage first (fast, no API call)
  2. Fallback to API re-fetch if cache empty (reliable)

**Why separate "En stock" and "Autres pièces" sections?**
- **Business requirement:** Clearly distinguish locally available parts from orderable TecDoc catalog
- **User benefit:** Immediate visibility of parts ready to ship vs. parts requiring order

**Why use SKU matching instead of article numbers?**
- **Database design:** Local `Product.sku` field stores manufacturer part numbers
- **Cross-reference:** TecDoc `articleNumber` matches SKU in local inventory
- **Flexibility:** Allows stock management independent of TecDoc IDs

---

### 5. Testing the Implementation

**Test Case 1: French License Plate**
```
Input: AA-229-TQ (France)
Expected: RENAULT TWINGO II, 500 articles, 50 displayed
Status: ✅ Verified working
```

**Test Case 2: Invalid Plate**
```
Input: INVALID123
Expected: Error message "Aucun véhicule trouvé"
Status: ✅ Error handling working
```

**Test Case 3: Stock Availability**
```
Scenario: TecDoc article matches local Product.sku
Expected: Green "En stock" badge with quantity
Status: ✅ Database cross-matching working
```

---

### 6. Features Delivered

✅ **License plate search from homepage** - Multi-country support (FR, PL, UA, DE, ES, IT)
✅ **TecDoc catalog integration** - Real-time access to 500+ spare parts per vehicle
✅ **Vehicle identification** - Automatic VIS resolution (make, model, kType)
✅ **Local stock availability** - Cross-matching with Product database
✅ **Responsive results page** - Clean UI with images, references, stock status
✅ **Two-tier display** - Separates in-stock from orderable parts
✅ **Fallback reliability** - Results always display (sessionStorage + API)
✅ **Error handling** - User-friendly messages at all levels
✅ **Loading states** - Better UX during API calls

---

### 7. Maintenance Notes

**Debugging:**
- Console logs prefixed with `[PlateSearch]` and `[PlateSearchResults]`
- Server logs use structured logging with `logger` from `lib/logger.ts`
- Check browser DevTools → Network tab for API response details

**Common Issues:**
- **"Aucun résultat trouvé"** → Check VIS/TecDoc API credentials in `.env`
- **Stock not showing** → Verify `Product.sku` matches TecDoc article numbers
- **Images not loading** → TecDoc images require `includeAll: true` in API request

**Performance:**
- Default: 50 articles per page (configurable via `perPage` parameter)
- VIS resolution: ~200-300ms
- TecDoc fetch: ~100-200ms
- Database lookup: ~10-50ms
- Total response time: ~400-500ms

---

## Update: Toggle View & Pagination (June 2026)

### 8. Enhanced UX Features

This update adds a toggle-based filtering system and client-side pagination for better user experience.

#### 8.1 Toggle View Implementation

**File: `app/search/plate/page.tsx` (Lines 37, 165-194)**

**New State Management:**
```typescript
const [viewMode, setViewMode] = useState<"IN_STOCK" | "TO_ORDER">("IN_STOCK");
```

**Filtering Logic:**
```typescript
// Separate articles by stock availability
const inStockResults = results.results.filter((r) => r.inStock);
const toOrderResults = results.results.filter((r) => !r.inStock);

// Display results based on toggle
const displayedResults = viewMode === "IN_STOCK" ? inStockResults : toOrderResults;
```

**Toggle UI (Lines 163-194):**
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

**Features:**
- **Two view modes:**
  - **"En stock"** (green): Shows only parts available in garage (DigitalOcean DB)
  - **"À commander"** (blue): Shows all other TecDoc catalog parts
- **Visual feedback:**
  - Active button has colored background (green/blue) with shadow
  - Inactive button has white background with border
  - Smooth transitions on state change
- **Count badges:** Real-time counters showing number of items in each category
- **Default state:** Opens with "En stock" view (most relevant for immediate purchase)

#### 8.2 Pagination Implementation

**State Management (Lines 35-36):**
```typescript
const [currentPage, setCurrentPage] = useState(1);
const [loadingPage, setLoadingPage] = useState(false);
```

**Page Loading Function (Lines 100-124):**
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

**Pagination UI (Lines 225-248):**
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

**Features:**
- **Server-side pagination:** Fetches new page from TecDoc API
- **Loading states:** Button disabled + loading indicator during fetch
- **Auto-scroll:** Smooth scroll to top on page change
- **Page counter:** Shows current page / total pages
- **Conditional rendering:** Only shows when totalFromTecDoc > 50

#### 8.3 Updated ArticleCard Component

**File: `app/search/plate/page.tsx` (Lines 262-251)**

**BEFORE:**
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

**AFTER:**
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

**Changes:**
- **Conditional stock badge:** Only shows for `article.inStock === true`
- **Universal "Ajouter au panier" button:** Same button for both in-stock and to-order items
- **Consistent styling:** Black button (matches site theme) instead of green
- **Added `isInStockView` prop:** Allows future customization based on active view mode

#### 8.4 Empty State Messages

**File: `app/search/plate/page.tsx` (Lines 210-222)**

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

**Features:**
- **Context-aware messaging:** Different messages for each view mode
- **Helpful suggestions:** Guides users to switch views or navigate pages
- **Clean design:** Gray background with subtle border (not alarming red)

---

### 9. Updated Features Delivered

✅ **License plate search from homepage** - Multi-country support (FR, PL, UA, DE, ES, IT)
✅ **TecDoc catalog integration** - Real-time access to 500+ spare parts per vehicle
✅ **Vehicle identification** - Automatic VIS resolution (make, model, kType)
✅ **Local stock availability** - Cross-matching with Product database
✅ **Responsive results page** - Clean UI with images, references, stock status
✅ **Toggle view system** - Switch between "En stock" and "À commander" (**NEW**)
✅ **Client-side pagination** - Navigate through TecDoc results pages (**NEW**)
✅ **Universal cart button** - Same "Ajouter au panier" for all items (**NEW**)
✅ **Fallback reliability** - Results always display (sessionStorage + API)
✅ **Error handling** - User-friendly messages at all levels
✅ **Loading states** - Better UX during API calls

---

### 10. Business Logic Summary

**Stock Source Mapping:**
- **"En stock"** → DigitalOcean PostgreSQL database (`Product.sku` matches TecDoc `articleNumber`)
- **"À commander"** → TecDoc catalog (items not found in local Product database)

**User Flow:**
1. User searches by license plate on homepage
2. Results page shows vehicle info + toggle buttons with counts
3. **Default view:** "En stock" (immediate availability)
4. User can toggle to "À commander" to see all TecDoc catalog items
5. Both views show "Ajouter au panier" button (cart logic handles stock vs. order)
6. Pagination available if total results > 50 items

**Technical Benefits:**
- **Reduced cognitive load:** Clear separation between available and orderable
- **Performance:** Only renders filtered items (not all 500 at once)
- **Flexibility:** Toggle persists during pagination navigation
- **Scalability:** Can extend with filters (category, price, brand) using same pattern

---

## Update: Dynamic License Plate Format (June 2026)

### 11. Country-Specific Plate Format Enhancement

The license plate input field now dynamically updates its placeholder to show the correct format based on the selected country.

#### 11.1 Implementation

**File: `components/home/home-inner.tsx` (PlateSearch component)**

**Added State Management:**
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

**Updated Select Element:**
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

**Dynamic Placeholder:**
```typescript
<input
  name="plate"
  placeholder={plateFormats[selectedCountry] || "AA-123-AA"}
  required
  disabled={loading}
/>
```

#### 11.2 Supported Plate Formats

| Country | Code | Placeholder Format | Example |
|---------|------|-------------------|---------|
| France | FR | AA-123-AA | AB-123-CD |
| Poland | PL | AB 12345 | WA 12345 |
| Ukraine | UA | AA 1234 BB | AB 1234 CD |
| Germany | DE | B-AB 1234 | B-MW 1234 |
| Spain | ES | 1234 ABC | 1234 BCD |
| Italy | IT | AB 123 CD | AB 123 CD |

#### 11.3 User Experience

**Before:**
- Static placeholder "AA-123-AA" regardless of country selection
- Users might be confused about correct format for their country

**After:**
- Placeholder updates immediately when country is changed
- Clear visual guidance for correct plate format
- Better UX for international users (PL, UA, DE, ES, IT)

#### 11.4 Technical Details

**Controlled Component Pattern:**
- Country select is now a controlled component using `value={selectedCountry}`
- State updates trigger immediate re-render with new placeholder
- No page refresh or API call needed for placeholder change

**Fallback Handling:**
```typescript
placeholder={plateFormats[selectedCountry] || "AA-123-AA"}
```
- If country code not found in map, defaults to French format
- Prevents undefined placeholder values

---

## Major Refactor: Unified Search Architecture (June 2026)

This update replaces the plate-only search with a shared backend + shared frontend supporting
**plate / VIN / kType** in one unified flow.

---

### 12. New Files Overview

| File | Role |
|------|------|
| `app/api/search/results/route.ts` | Unified POST endpoint — plate, VIN, kType |
| `app/search/results/page.tsx` | Unified results page — stock + catalog dual view |
| `app/search/plate/page.tsx` | Thin redirect → `/search/results?type=plate&...` |
| `lib/vis.ts` | Added `resolveVin()` alongside existing `resolvePlate()` |
| `lib/tecdoc.ts` | Added `getVehicleDetails()`, `oemNumbers` mapping, `VehicleDetails` type |
| `lib/tecdoc-category-map.ts` | TecDoc assemblyGroupName → DB categoryId mapping |

---

### 13. Unified API Endpoint — `POST /api/search/results`

**File:** `app/api/search/results/route.ts`

Single endpoint that handles all three search types.

#### Request

```typescript
{
  type: "plate" | "vin" | "ktype";
  q: string;               // plate number, VIN, or kTypeNumber
  page?: number;           // default: 1
  perPage?: number;        // default: 50
  assemblyGroupNodeId?: number;  // optional TecDoc category filter
}
```

#### Response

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

#### Internal flow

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

#### OEM Cross-Reference Matching

Stock matching uses a two-step approach:

1. **Build OEM set** from all TecDoc article numbers + `oemNumbers` fields:
   ```typescript
   const normalize = (ref: string) => ref.replace(/[\s\-]/g, '').toUpperCase();
   for (const article of tecDocArticles) {
     oemSet.add(normalize(article.articleNumber));
     for (const oe of article.oemNumbers) {
       oemSet.add(normalize(oe.articleNumber));
     }
   }
   ```

2. **Match against DB products** on `sku`, `code`, and `crossCode`:
   ```typescript
   // crossCode entries can have prefixes like "BOSCH: 0261210170"
   const crossRefs = product.crossCode
     .split(/[,\r\n]+/)
     .map(r => r.replace(/^[A-Z][A-Z\s\.\+\-]*:\s*/, ''));  // strip "BRAND: " prefix

   return refs.some(r => oemSet.has(normalize(r)));
   ```

3. **Fallback**: if 0 OEM matches → return all stocked products (covers test accounts
   where TecDoc returns no OEM numbers).

---

### 14. VIS Updates — `lib/vis.ts`

#### Added: `resolveVin(vin, lang)`

Resolves a 17-character VIN to a list of `VISVehicle` objects.

```typescript
export async function resolveVin(vin: string, lang = 'fr'): Promise<VISVehicle[]>
```

- Validates format: `/^[A-HJ-NPR-Z0-9]{17}$/` (I, O, Q excluded per ISO 3779)
- Mock mode: `VIS_MOCK=true` returns the default test vehicle (kType 108006, MERCEDES-BENZ C S205)
- Real call: `GET {VIS_BASE_URL}/api/v1/vin/{VIN}?lang=fr`
- Same headers and response parsing as `resolvePlate()`

#### VISVehicle shape

```typescript
interface VISVehicle {
  kTypeNumber: number;
  carName: string;
  mfrName: string;
  firstCountry: string;
}
```

> **Note:** The `ktype` field from the raw VIS response is mapped to `kTypeNumber`.
> The raw field is called `ktype` (lowercase), not `kTypeNumber`.

---

### 15. TecDoc Client Updates — `lib/tecdoc.ts`

#### Added: `getVehicleDetails(kTypeNumber)`

Fetches rich vehicle technical data via `getLinkageTargets`.

```typescript
export async function getVehicleDetails(kTypeNumber: number): Promise<VehicleDetails | null>
```

Always wrapped in `try/catch` — returns `null` on any error (non-fatal).

> **Note :** le format de requête initial était cassé (`articleCountry`, `linkageTargetIds` en tableau).
> Corrigé en juin 2026 — voir §32 pour le format exact et les corrections de noms de champs.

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
  fuelType: string;               // ajouté juin 2026
  engineType: string;
  bodyStyle: string;              // normalisé via normalizeBodyStyle() → labels français
  driveType: string;
  engineCode: string;
}
```

#### Fixed: `oemNumbers` mapping

Previously `oemNumbers` was never extracted from the raw API response.
Now fully mapped in `getArticlesByVehicle()`:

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

#### Fixed: `getLinkageTargets` request format

> **Obsolète — voir §32 pour le format définitif.** Le format ci-dessous était une
> correction intermédiaire ; il causait encore `400 "Field 'country' must be not null"`.
> La correction finale utilise `linkageTargetCountry` + `linkageTargetIds: { type, id }`.

```typescript
// Format intermédiaire (toujours cassé) :
linkageTargetIds: [{ linkageTargetId: 108006, linkageTargetType: 'P' }]

// Format final fonctionnel (§32) :
linkageTargetCountry: 'fr',
linkageTargetIds: { type: 'P', id: kTypeNumber },
includeAllFacets: true,
```

---

### 16. Homepage Search — `components/home/home-inner.tsx`

#### PlateSearch

Calls `POST /api/search/results` with `{ type: "plate", q: plate }`.
Stores response in `sessionStorage` under a timestamped key, then navigates:

```
/search/results?type=plate&q=DR-860-EY&key=search_1717000000000
```

The results page reads the key on mount, hydrates immediately without a second API call,
then removes the key from storage.

#### VinSearch

Fully functional VIN search component:

- Input validation: `/^[A-HJ-NPR-Z0-9]{17}$/i`
- Character counter shown when input is 1–16 characters
- Amber border highlight when length is incomplete
- Submit button disabled until VIN is valid
- Same sessionStorage + redirect pattern as plate search

---

### 17. Unified Results Page — `app/search/results/page.tsx`

#### URL parameters

| Param | Values | Description |
|-------|--------|-------------|
| `type` | `plate` \| `vin` \| `ktype` | Search method |
| `q` | string | The search value |
| `key` | string | Optional sessionStorage key for instant hydration |

#### Routing: plate redirect

`app/search/plate/page.tsx` is now a server-side redirect component:

```typescript
export default async function PlateRedirectPage({ searchParams }) {
  const params = await searchParams;
  redirect(`/search/results?type=plate&q=${params.plate ?? ""}&key=${params.key ?? ""}`);
}
```

Old bookmarks and external links to `/search/plate?plate=XX-XXX-XX` are automatically forwarded.

#### Multiple vehicles selector

When VIS returns more than one vehicle match (same plate registered to multiple body styles),
the page shows a selector strip. Each button navigates to `/search/results?type=ktype&q={kTypeNumber}`.

#### Vehicle info card

Collapsible card showing all available `VehicleDetails` fields:
Années · Puissance · Cylindrée · Cylindres · Soupapes · Motorisation · Carrosserie · Transmission · Code moteur · kType TecDoc.

On mobile the detail rows are hidden behind a "Voir détails" button to save space.

---

### 18. Dual-System Category Filtering

This is the most significant UX feature. The sidebar and stock filtering use two completely
different data sources depending on the active tab.

#### System 1 — "En stock" tab: DB categoryId filtering

Every `Product` in the database has a `categoryId` (FK to the `Category` table).
When a DB category is selected in the sidebar, stock results are filtered client-side:

```typescript
displayedStock = baseStockResults.filter(p => activeDbCategoryIds.includes(p.categoryId));
```

**No API call is made.** The full stock result set (`baseStockResults`) is loaded once on
initial page load and never overwritten.

`activeDbCategoryIds` is derived from the selected parent + all its children:

```typescript
// Selecting "Filtration" (id: 35, children: [36,37,38,39,103,67,68])
// shows all products with categoryId in [35, 36, 37, 38, 39, 103, 67, 68]

// Selecting child "Filtres à huiles" (id: 39)
// shows only products with categoryId === 39
```

#### System 2 — "À commander" tab: TecDoc assemblyGroupNodeId filtering

When a TecDoc category is selected, a new `POST /api/search/results` call is made
with `assemblyGroupNodeId`. The catalog results update; the stock results are preserved
from `baseStockResults`.

#### Linking the two systems — green stock badges

In the "À commander" sidebar, each TecDoc assembly group child that maps to a DB category
shows a green badge with the live stock count:

```
Filtre à huile  [39]  [4 en stock]
                       ↑ clicking this switches to "En stock" tab
                         filtered to categoryId=39 (Filtres à huiles)
```

The mapping is resolved via `TECDOC_TO_DB_CATEGORY[assemblyGroupName]`, then
`baseStockResults.filter(p => p.categoryId === dbCatId).length`.

#### State architecture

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

### 19. TecDoc Category Map — `lib/tecdoc-category-map.ts`

Three exports used throughout the frontend:

#### `TECDOC_TO_DB_CATEGORY`

Maps ~230 TecDoc `assemblyGroupName` strings to Andrij's DB `categoryId`:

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

Human-readable French label for every DB `categoryId` (92 entries):

```typescript
export const DB_CATEGORY_NAMES: Record<number, string> = {
  35:  "Filtration",
  36:  "Filtres à air",
  48:  "Freinage",
  // ...
};
```

#### `DB_PARENT_CATEGORIES`

14 parent categories with their child IDs — drives the stock sidebar tree:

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

The catalog sidebar uses the same structure to group the 316 unique TecDoc assembly groups
into these 14 parent buckets (+ "Autres" for unmapped groups).

---

### 20. Sidebar Components

#### `StockSidebar` (stock tab)

- Source: `DB_PARENT_CATEGORIES`
- Shows only parents with `dbStockCounts[parent.id] > 0`
- Click parent → filter all products in parent + children
- Click child → filter only that child's products
- Expand/collapse arrow per parent row
- Child items hidden when count = 0

#### `CatalogSidebar` (catalog tab)

- Source: TecDoc `assemblyGroups` from API, deduplicated and grouped via `buildTecDocGrouped()`
- 10 groups shown by default, "Voir N catégories supplémentaires" button
- Click child → `POST /api/search/results` with `assemblyGroupNodeId`, auto-switches to catalog tab
- Green `X en stock` badge on any child that maps to a DB category with stock > 0
- Clicking the badge switches to stock tab filtered to that DB category

#### `DualSidebar` wrapper

```typescript
function DualSidebar(props: SidebarProps) {
  if (props.activeTab === "stock") return <StockSidebar ... />;
  return <CatalogSidebar ... />;
}
```

Same `DualSidebar` is used for both the desktop `<aside>` and the mobile bottom sheet.

#### Mobile bottom sheet

- Trigger: "Filtrer par catégorie" button (only on `md:hidden`)
- Overlay: `fixed inset-0 bg-black/40` — click outside to dismiss
- Panel: `absolute bottom-0 ... rounded-t-2xl max-h-[78vh]`
- Header changes label: "Filtrer par catégorie" (stock) vs "Filtrer par pièce" (catalog)

---

### 21. Environment Variables — Full Reference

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

### 22. Known Limitations (Test / Sandbox Accounts)

| Limitation | Cause | Workaround |
|------------|-------|------------|
| `getVehicleDetails()` peut retourner `null` sur certains kTypes | Données sandbox incomplètes — retourne `null` gracieusement | La fiche véhicule affiche quand même les données VIS (make, model) |
| `oemNumbers` vide pour certains véhicules | Sandbox TecDoc retourne des OEM limités | Stock fallback : si 0 OEM match → tous les produits en stock sont affichés (§28) |
| VIS retourne kType 108006 (Mercedes) pour toute plaque | `VIS_MOCK=true` actif | Passer `VIS_MOCK=false` avec de vraies credentials VIS |
| `getAssemblyGroupFacets` peut retourner 400 sur certains kTypes | Restriction du scope du compte provider | Wrappé en `.catch(() => [])` — sidebar masquée si vide |
| 7–9 marques seulement dans le sandbox TecDoc | Compte d'évaluation TecAlliance | Commande complète nécessaire pour accès à toutes les marques (§26) |

---

### 23. Complete User Flow (Current State)

```
Homepage
  ├── Tab "Par immatriculation"
  │     └── Enter plate (e.g. DR-860-EY) + country (FR)
  │           └── POST /api/search/results { type:"plate", q:"DR-860-EY" }
  │                 ├── VIS → kType 108006 (MERCEDES-BENZ C S205)
  │                 ├── TecDoc → 1095 articles, 413 assembly groups
  │                 ├── Prisma → 14 matched stock products with categoryId
  │                 └── sessionStorage + redirect
  │                       └── /search/results?type=plate&q=DR-860-EY&key=search_...
  │
  ├── Tab "Par VIN"
  │     └── Enter 17-char VIN
  │           └── Same flow with type:"vin"
  │
  └── Tab "Par référence/nom"
        └── /search?q=... (existing full-text search)


Results Page /search/results
  │
  ├── Vehicle info card (make, model, power, displacement, engine code)
  │
  ├── [En stock tab] ←─── active by default
  │     ├── Sidebar: DB parent categories with stock counts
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
  │     └── Product grid (green cards, stock badge, price, "Voir le produit")
  │
  └── [À commander tab]
        ├── Sidebar: TecDoc groups (aligned to DB parents)
        │     Freinage → Disque de frein [17], Plaquette de frein [21] [1 en stock] ←── badge
        │     Filtration → Filtre à huile [39] [4 en stock], Filtre à air [10]
        │     ...
        │
        └── Catalog grid (blue cards, article ref, manufacturer, "Commander")
```

---

### 24. Adding New TecDoc → DB Category Mappings

When a TecDoc assembly group name is not matched and falls into "Autres":

1. Find the TecDoc name in the API response (check `assemblyGroups` in the JSON)
2. Find the matching DB category via:
   ```sql
   SELECT id, name, slug FROM "Category" WHERE name ILIKE '%keyword%';
   ```
3. Add the entry to `lib/tecdoc-category-map.ts`:
   ```typescript
   "Exact TecDoc assemblyGroupName": dbCategoryId,
   ```
4. If the DB category is a child of a new parent not in `DB_PARENT_CATEGORIES`, add the parent.

No API changes are needed — the mapping is purely client-side in `buildTecDocGrouped()`.

---

### 25. VIS Mock Mode

Set `VIS_MOCK=true` in `.env` to bypass the real VIS API entirely during development.
This avoids consuming the 100-click sandbox quota on every hot-reload or test run.

```env
VIS_MOCK=true
```

When mock mode is active, **any** plate or VIN submitted returns the same hardcoded vehicle.
Three test plates were validated against the real VIS API and are used as reference:

| Plate | kTypeNumber | Vehicle |
|-------|-------------|---------|
| `AA-229-TQ` | 23486 | RENAULT TWINGO II (CN0_) |
| `DR-860-EY` | 108006 | MERCEDES-BENZ C (S205) |
| `DB-925-NC` | 32161 | PEUGEOT 308 II (L3_, L8_) |

The mock always returns kType **108006** (Mercedes C S205) because that vehicle returns
full OEM numbers from TecDoc, making it the most useful for end-to-end testing of
stock matching logic.

Switch to `VIS_MOCK=false` (or remove the variable) when using real credentials or
testing plate resolution accuracy.

---

### 26. TecDoc Test Account Limitations

The current TecDoc account is a **sandbox / evaluation account** provided by TecAlliance.
The following constraints apply until full production access is granted.

#### Brands available in sandbox

Only 7 brands return article data. Any vehicle outside these brands returns 0 articles:

| Brand | Notes |
|-------|-------|
| FAST | Original sandbox brand |
| FEBI BILSTEIN | Original sandbox brand |
| METZGER | Original sandbox brand |
| JP GROUP | Original sandbox brand |
| VIKA | Original sandbox brand |
| OREX | Original sandbox brand |
| HERTH+BUSS ELPARTS | Original sandbox brand |
| BOSCH | Added June 2026 — confirmed by Youcef Bensid — returns OEM numbers, used for stock matching tests |
| SKF | Added June 2026 — confirmed by Youcef Bensid — bearings, suspension parts |

Any other manufacturer (MANN-FILTER, BREMBO, VALEO, NGK, CONTINENTAL, etc.) will not appear in results
even if TecDoc lists them for the vehicle.

#### VIS API quota

- **100 clicks** total on the sandbox key
- **Expiry: end of June 2026** — credentials become invalid after this date
- Use `VIS_MOCK=true` during development to preserve the quota for integration testing

#### `getLinkageTargets` blocked

`getVehicleDetails()` calls `getLinkageTargets` internally. This method requires a `country`
field that the sandbox account does not support:

```
400 Bad Request — Field 'country' must be not null
```

This means `vehicle.details` will always be `null` in development.
The results page handles this gracefully — the vehicle info card still shows
make/model from the VIS response. Full vehicle technical data (power, engine code, etc.)
will work automatically once the production key is activated.

#### `assemblyGroupFacets` on some kTypes

Certain kType numbers return 0 assembly groups on the sandbox. This is a data access
restriction, not a code bug. The sidebar simply does not render when `assemblyGroups` is empty.

---

### 27. Local DB Sync from DigitalOcean

To sync production data (products, categories, stock) to the local Docker PostgreSQL
for realistic testing:

#### 1. Export from DigitalOcean

```bash
# On DigitalOcean managed database (via their dashboard → Connection string)
psql "postgresql://user:pass@host:port/partsline?sslmode=require" \
  -c "\COPY \"Product\" TO '/tmp/products.csv' WITH (FORMAT CSV, HEADER)"

psql "postgresql://user:pass@host:port/partsline?sslmode=require" \
  -c "\COPY \"Category\" TO '/tmp/categories.csv' WITH (FORMAT CSV, HEADER)"

psql "postgresql://user:pass@host:port/partsline?sslmode=require" \
  -c "\COPY \"ProductImage\" TO '/tmp/images.csv' WITH (FORMAT CSV, HEADER)"
```

#### 2. Import to local Docker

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

#### 3. Verify

```bash
psql "postgresql://partsline:partsline@localhost:5432/partsline" \
  -c "SELECT COUNT(*) FROM \"Product\"; SELECT COUNT(*) FROM \"Category\";"
```

> **Note:** Product images point to S3/MinIO URLs. If running fully offline, images
> will show "Photo indisponible" — this does not affect search or stock matching.

---

### 28. Stock Fallback Logic

When the OEM cross-reference matching returns **0 matched products**, the API falls back
to returning **all stocked products** instead of an empty list:

```typescript
// app/api/search/results/route.ts
stockResults = allStocked.filter(p => matchesOemSet(p, oemSet)).map(toStockProduct);

if (stockResults.length === 0) {
  // Fallback: show entire stock when no OEM match found
  stockResults = allStocked.map(toStockProduct);
}
```

**Why this happens:**

- The sandbox TecDoc account returns no `oemNumbers` for many vehicles/brands
- Without OEM numbers, the set-intersection matching finds nothing
- Showing all stock is better UX than an empty "En stock" tab

**When this will be removed:**

Once full TecDoc production access is active, `oemNumbers` will be populated for all
brands. Stock matching will return precise results and the fallback will no longer
trigger in normal usage.

**How to detect it in logs:**

```
[POST /api/search/results] No OEM match — fallback to all stock { fallbackCount: 47 }
```

If you see this log in production after the production key is activated, it means
the product's `sku`, `code`, or `crossCode` does not match any TecDoc article number
for that vehicle — it is not a bug but a genuine data gap.

---

### 29. Planned Features

The following features are scoped but not yet implemented, pending either TecAlliance
production access or internal prioritisation.

#### ~~Recherche par marque / modèle / moteur~~ ✅ DONE (see §31)

#### ~~Fiche technique véhicule complète~~ ✅ DONE (see §32)

#### Badge "TecAlliance TecDoc Inside"

**Status:** TODO — contractual obligation.

Per the TecAlliance terms, the **TecDoc Inside** signet must be displayed in the
application wherever TecDoc data is shown. The badge assets and placement rules are
provided by TecAlliance upon contract finalisation.

Suggested placement: footer of `app/search/results/page.tsx`, below the catalog grid.

#### Déploiement DigitalOcean

**Status:** Ready to deploy — see §30 for required env vars.

---

### 30. DigitalOcean Deployment

When deploying to DigitalOcean App Platform, add the following environment variables
in the App Platform dashboard (Settings → App-Level Environment Variables):

| Variable | Value | Notes |
|----------|-------|-------|
| `TECDOC_API_KEY` | `<from TecAlliance>` | Production key — different from sandbox |
| `TECDOC_PROVIDER_ID` | `<numeric ID>` | Provided by TecAlliance at contract signature |
| `TECDOC_BASE_URL` | `https://webservice.tecalliance.services/pegasus-3-0` | Same for prod |
| `VIS_BASE_URL` | `https://vehicle-identification.tecalliance.services` | Same for prod |
| `VIS_API_KEY` | `<from TecAlliance>` | Production VIS key |
| `VIS_PROVIDER_ID` | `<numeric ID>` | VIS provider ID |
| `VIS_MOCK` | `false` | **Must be `false` in production** |

> **Important:** Do not set `VIS_MOCK=true` in production. It will cause every search
> to return the same Mercedes C S205 regardless of the plate entered.

All other app variables (`DATABASE_URL`, `S3_*`, `NEXTAUTH_*`, etc.) follow the existing
DigitalOcean deployment configuration and are not affected by the TecDoc integration.

---

## Update: Cascade Vehicle Search, Vehicle Details Fix, Category Mapping & Design (June 2026)

---

### 31. Cascade Vehicle Search — "Par véhicule" Tab

The `VehicleSearch` component in `components/home/home-inner.tsx` is now fully wired
to three new TecDoc API routes. Users can drill from make → model series → engine variant
and submit to the unified results page.

#### New API Routes

| Route | Method | Description |
|-------|--------|-------------|
| `/api/vehicles/makes` | GET | Returns all makes (~1171) from TecDoc mfrFacets |
| `/api/vehicles/models?mfrId=X` | GET | Returns all model series for a make (auto-paginated) |
| `/api/vehicles/engines?mfrId=X&modelSeriesId=Y` | GET | Returns engine variants for a model |

#### `getMakes()` — `lib/tecdoc.ts`

Calls `getLinkageTargets` with `includeMfrFacets: true` and `perPage: 0` to retrieve
the manufacturers facet without fetching any vehicle records.

```typescript
getLinkageTargets: {
  linkageTargetCountry: 'fr',
  lang: 'fr',
  provider: providerId,
  perPage: 0,
  includeMfrFacets: true,
}
```

**Important:** `mfrFacets` in the response is an object `{ total: N, counts: [...] }`,
**not** a bare array. The makes list is at `mfrFacets.counts`.

```typescript
const counts = Array.isArray(raw.mfrFacets)
  ? raw.mfrFacets
  : (raw.mfrFacets as { counts?: Array<...> })?.counts ?? [];
```

Returns ~1171 makes sorted A–Z.

#### `getModelSeries(mfrId)` — `lib/tecdoc.ts`

Fetches `linkageTargetType: 'S'` (model series) for the given `mfrId`. TecDoc caps
`perPage` at **100**, so the function auto-paginates using `Promise.all`:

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

**Field mapping corrections** (TecDoc returns different names than documented):

| Expected (wrong) | Actual field in TecDoc response |
|------------------|---------------------------------|
| `vehicleModelSeriesId` | `linkageTargetId` |
| `vehicleModelSeriesName` | `description` |

Using `vehicleModelSeriesId` causes `NaN` IDs — model selection appeared to work
visually but set `selectedModelSeriesId = NaN` (falsy), keeping Motorisation disabled.

Example: MERCEDES-BENZ returns **306** model series across 4 pages.

#### `getEngines(mfrId, vehicleModelSeriesId)` — `lib/tecdoc.ts`

Fetches `linkageTargetType: 'P'` (passenger cars) filtered by make + model series.
The `vehicleModelSeriesId` passed here is the `linkageTargetId` from the "S" response.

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

**Field mapping corrections:**

| Expected (wrong) | Actual field in TecDoc response |
|------------------|---------------------------------|
| `constructionIntervalFrom` | `beginYearMonth` |
| `constructionIntervalTo` | `endYearMonth` |
| `powerKw` | `kiloWattsFrom` |
| `powerHp` | `horsePowerFrom` |
| `cylinderCapacityCcm` | `capacityCC` |

Results are sorted: **Diesel → Essence → Hybride → Électrique → Autre**, then by `powerKw`
ascending within each fuel group.

#### Motorisation Dropdown — `<optgroup>` by Fuel Type

The Motorisation `<select>` groups options by fuel using HTML `<optgroup>`:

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

Empty groups are not rendered. Only groups with at least one engine appear.

#### Submit Flow

On form submit, `VehicleSearch` POSTs to `/api/search/results` with
`{ type: 'ktype', q: String(selectedKType) }` — the same unified endpoint used by
plate and VIN search. The user lands on the same results page with full catalog and
stock filtering.

---

### 32. Vehicle Details Fix — `getVehicleDetails()`

`getVehicleDetails()` in `lib/tecdoc.ts` was rewritten to use the correct
TecAlliance Pegasus 3.0 request format (confirmed with TecAlliance support).

#### Old format (broken)

```typescript
getLinkageTargets: {
  articleCountry: 'FR',       // wrong field name
  linkageTargetIds: [         // wrong: array of typed objects
    { linkageTargetId: kTypeNumber, linkageTargetType: 'P' }
  ],
  includeAll: true,           // wrong flag name
}
```

This caused `400 Bad Request: Field 'country' must be not null`.

#### Correct format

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

#### Field mapping (all corrected)

| Interface field | TecDoc response field |
|----------------|-----------------------|
| `constructionIntervalFrom` | `beginYearMonth` |
| `constructionIntervalTo` | `endYearMonth` |
| `powerKw` | `kiloWattsFrom` |
| `powerHp` | `horsePowerFrom` |
| `cylinderCapacityCcm` | `capacityCC` |
| `cylinderCapacityLiter` | `capacityLiters` |
| `fuelType` | `fuelType` (direct) |
| `engineCode` | `engines[0].code` (nested) |

Added `fuelType: string` to the `VehicleDetails` interface.

#### Body style normalization

`bodyStyle` raw values from TecDoc are English/German technical terms. A
`normalizeBodyStyle()` function maps them to French user-friendly labels:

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

Values not in the map are passed through unchanged.

#### VehicleInfoBlock fields displayed

The results page vehicle info card shows all available fields:
Années · Puissance (kW/ch) · Cylindrée (cm³/L) · Cylindres/Soupapes ·
Carburant · Carrosserie · Transmission · Code moteur · kType TecDoc.

---

### 33. Category Mapping Improvements

#### 153 new entries in `TECDOC_TO_DB_CATEGORY`

**Before:** ~207 entries — large "Autres" bucket catching ~1452 unmapped TecDoc groups.

**After:** 360 entries — "Autres" reduced to near zero for the test vehicle.

New mappings added across all parent sections:

| Section | Examples of newly mapped groups |
|---------|--------------------------------|
| Mélange air/carburant | Injecteur, Pompe d'injection, Rampe injection HP |
| Refroidissement | Radiateur de chauffage, Vase expansion, Thermostat |
| Échappement | Catalyseur, Filtre à particules, Silencieux |
| Feux / Éclairage | Projecteur, Feu arrière, Ampoule |
| Carrosserie extérieure | Pare-choc, Aile, Capot, Vitre |
| Verrouillage | Serrure, Poignée de porte, Barillet |
| Sécurité passive | Airbag, Ceinture de sécurité |
| Confort habitacle | Lève-vitre, Rétroviseur, Tapis |

To add new mappings when a group falls into "Autres", see §24.

#### `cachedTotal` — sidebar count fix

**Bug:** The "Toutes catégories" badge in the catalog sidebar was showing **4526**
(sum of all assembly group facet counts) instead of **1095** (actual articles for the vehicle).

**Root cause:** `totalFromTecDoc` in the results page state was being overwritten every
time a category filter API call returned a smaller `totalMatchingArticles`.

**Fix:** A `cachedTotal` state is set once on initial page load and never overwritten:

```typescript
// Set once on first successful load
if (cachedTotal === null) setCachedTotal(result.totalFromTecDoc);

// Sidebar always reads cachedTotal, not result.totalFromTecDoc
<CatalogSidebar total={cachedTotal} ... />
```

#### Active filter tab label

When a category filter is active, the active tab button now shows both the count
**and** the current category name:

```
À commander [243] • Filtre d'habitacle
```

When no filter is active, it shows the total:

```
À commander [1095]
```

---

### 34. Design Updates

#### Upstream sync — petro-alksv1991/partsline

Merged 68 files from `upstream/main` (Petro's branch). This introduced the new black
design system, updated garage/workshop views, `SearchAutocomplete` component,
`CategorySidebar`, and a `price` field on `RepairOrder`.

Merge was done via:

```bash
git remote add upstream https://github.com/petro-alksv1991/partsline
git fetch upstream
git merge upstream/main
```

Conflicts resolved: `tsconfig.tsbuildinfo` (kept `--theirs`).

#### Partsline yellow — `#FFE208`

All green accent colors in `app/search/results/page.tsx` replaced with Partsline yellow `#FFE208`:

- Active tab button background
- Stock badge background
- "En stock" count badges
- Green → yellow throughout the results UI

The stock cards use a white background. The `#FFE208` yellow is used for badges and
call-to-action elements.

#### CatalogArticleCard — SVG car placeholder

The `CatalogArticleCard` component now shows a car SVG icon when no `imageUrl` is
available from TecDoc, replacing the previous "Photo indisponible" text.

---

### 35. Updated Features Delivered

✅ **License plate search** — Multi-country (FR, PL, UA, DE, ES, IT)
✅ **VIN search** — 17-char validation, same unified results page
✅ **TecDoc catalog integration** — 1095+ articles per vehicle
✅ **Vehicle identification** — VIS plate/VIN → kTypeNumber
✅ **Local stock cross-matching** — OEM reference matching against Product DB
✅ **Responsive results page** — Dual tab (En stock / À commander)
✅ **Dual-system category sidebar** — DB categoryId (stock) + TecDoc nodeId (catalog)
✅ **360+ TecDoc → DB category mappings** — "Autres" near zero
✅ **Cascade vehicle search** — Make → Model (all 306 for Mercedes) → Engine with fuel grouping
✅ **Full vehicle technical sheet** — Years, power (kW/ch), displacement, engine code, fuel, body, drive
✅ **Catalog count fix** — "Toutes catégories" always shows vehicle total (not inflated sum)
✅ **Image placeholder** — SVG car icon instead of text
✅ **Partsline yellow design** — `#FFE208` replaces green throughout results UI
✅ **Motorisation optgroup** — Grouped by Diesel / Essence / Hybride / Électrique

---

### 36. Known Notes (TecDoc API Field Quirks)

These were discovered via raw response logging and differ from the official documentation.

| Function | Issue | Correct approach |
|----------|-------|-----------------|
| `getMakes()` | `mfrFacets` is `{ total, counts: [] }` not a bare array | Read `.counts`, not the root value |
| `getModelSeries()` | Field is `linkageTargetId`, not `vehicleModelSeriesId` | Map `t.linkageTargetId` |
| `getModelSeries()` | `perPage` capped at 100 — auto-paginate to get all results | Fetch page 1, read `total`, `Promise.all` remaining pages |
| `getEngines()` | Power fields are `kiloWattsFrom` / `horsePowerFrom`, not `powerKw` / `powerHp` | Use TecDoc's actual field names |
| `getEngines()` | Displacement is `capacityCC`, not `cylinderCapacityCcm` | Use `t.capacityCC` |
| `getEngines()` | Dates are `beginYearMonth` / `endYearMonth`, not `constructionIntervalFrom/To` | Use `t.beginYearMonth` |
| `getVehicleDetails()` | Old format with `articleCountry` + array `linkageTargetIds` → `400 "Field 'country' must be not null"` | Use `linkageTargetCountry` + object `{ type, id }` |
| `getModelSeries()` | Using `lgeTargetCountry` (typo from spec) → same `400` error | Correct field is `linkageTargetCountry` |

---