/**
 * Версія даних TecDoc через `getVersion` (актуальний сервіс; `getPegasusVersionInfo2` ЗАСТАРІЛИЙ).
 * Ключ інвалідації УСІХ кешів (LinkedSet персистентний + кеші пам'яті процесу).
 *
 * ІЗОЛЬОВАНИЙ модуль: НУЛЬ імпортів з engine/tecdoc/category-match/constructor-groups → без циклів
 * (constructor-groups імпортує tecdoc+category-match, тож version-fetcher мусить жити окремо).
 *
 * Тег = `supplierDataVersion|r{referenceDataVersion}` — рядок «as-is» (НЕ парсити як дату, пор. онбординг).
 * supplierData = каталог (артикули), referenceData = авто (linkage) → обидва впливають на зв'язаний set.
 * НЕ включаємо buildVersion: він міняється на КОЖЕН hotfix-білд (…release_hotfix) навіть без зміни даних →
 * зайва інвалідація. Ключуємо ЛИШЕ на версіях ДАНИХ. Кеш пам'яті 24 год; репли — тижневий bucket.
 */
const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const ENDPOINT = '/services/TecdocToCatDLB.jsonEndpoint';
const TTL_MS = 24 * 60 * 60 * 1000;

let versionCache: { v: string; at: number } | null = null;

export async function getTecdocVersion(): Promise<string> {
  if (versionCache && Date.now() - versionCache.at < TTL_MS) return versionCache.v;
  const apiKey = process.env.TECDOC_API_KEY;
  const provider = parseInt(process.env.TECDOC_PROVIDER_ID ?? '', 10);
  let v = '';
  try {
    if (apiKey && !Number.isNaN(provider)) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12_000);
      try {
        const res = await fetch(`${BASE}${ENDPOINT}`, {
          method: 'POST', signal: controller.signal,
          headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey },
          body: JSON.stringify({ getVersion: { provider } }),
        });
        if (res.ok) {
          const j: any = await res.json();
          // getVersion → supplierDataVersion / referenceDataVersion («as-is», версії ДАНИХ)
          const sup = j?.supplierDataVersion ?? '';
          const ref = j?.referenceDataVersion ?? '';
          if (sup) v = `${sup}|r${ref}`.slice(0, 40);
        }
      } finally { clearTimeout(timer); }
    }
  } catch { /* репли нижче */ }
  if (!v) v = `wk-${new Date().getUTCFullYear()}-${Math.floor(Date.now() / (7 * 86400000))}`;
  versionCache = { v, at: Date.now() };
  return v;
}
