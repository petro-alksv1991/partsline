// Кеш результатів countArticleVehicleLinkage за парою (productId, kType) — щоб гейт
// «preuve de linkage» (route.ts), тепер УНІВЕРСАЛЬНИЙ (застосовується до БУДЬ-ЯКОГО продукту,
// а не лише до 19 flaggés), не робив повторний searchType=0 при кожному перегляді тієї ж
// категорії для того ж véhicule. Живе в пам'яті процесу (route runtime=nodejs), TTL 24h.
//
// Значення = linked count (0 = не прив'язаний → приховати ; >0 = прив'язаний → показати).
// -1 (мережева помилка) НЕ кешується — щоб наступний запит повторив спробу (без хибного негативу).
// Це ПРИСКОРЮВАЧ, НЕ умова активації: пропуск (miss) → живий виклик, не пропуск продукту.

const TTL_MS = 24 * 60 * 60 * 1000; // 24h
const MAX_ENTRIES = 20_000;         // запобіжник пам'яті (LRU-ish: чистимо найстаріші)

interface Entry { linked: number; ts: number }
const cache = new Map<string, Entry>();

const key = (productId: number, kType: number) => `${productId}:${kType}`;

/** linked count кешований і свіжий, або undefined (miss/протух). */
export function getLinkageCached(productId: number, kType: number): number | undefined {
  const e = cache.get(key(productId, kType));
  if (!e) return undefined;
  if (Date.now() - e.ts > TTL_MS) { cache.delete(key(productId, kType)); return undefined; }
  return e.linked;
}

/** Кешує результат (тільки linked ≥ 0 ; -1 = помилка мережі — не кешуємо). */
export function setLinkageCached(productId: number, kType: number, linked: number): void {
  if (linked < 0) return;
  if (cache.size >= MAX_ENTRIES) {
    // Map зберігає порядок вставки → видаляємо найстаріші 10%.
    let n = Math.ceil(MAX_ENTRIES * 0.1);
    for (const k of cache.keys()) { if (n-- <= 0) break; cache.delete(k); }
  }
  cache.set(key(productId, kType), { linked, ts: Date.now() });
}

/** Діагностика/тести. */
export function linkageCacheSize(): number { return cache.size; }
