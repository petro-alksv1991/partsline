/**
 * MATCHING_V2 (бінарний перемикач) — групи виробників ЗА mfrId (ніколи за рядком) + чутливість категорії.
 * Виправлення (аудит BINARY_REPORT):
 *   - Opel/Vauxhall = АВТОНОМНА група (винесена з PSA і GM): їхні OE матчать лише Opel/Vauxhall.
 *   - GENERAL MOTORS (mfrId 753) доданий до групи GM.
 * Резолюція: getMakes() (список марок TecDoc) → mfrId. Кеш процесу.
 */
import { getMakes } from '../tecdoc';

const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const ENDPOINT = '/services/TecdocToCatDLB.jsonEndpoint';
function cfg() { const apiKey = process.env.TECDOC_API_KEY; const provider = parseInt(process.env.TECDOC_PROVIDER_ID ?? '', 10); if (!apiKey || Number.isNaN(provider)) throw new Error('TECDOC creds відсутні'); return { apiKey, provider }; }

// Групи за виразом на назві марки (резолвляться у mfrId через getMakes) + явні додавання mfrId.
const GROUP_REGEX: Record<string, RegExp> = {
  PSA:            /^(CITRO[ËE]N|PEUGEOT|DS)\b/,          // Opel винесено → автономна група
  VAG:            /^(VOLKSWAGEN|VW|AUDI|SEAT|[SŠ]KODA|PORSCHE)\b/,
  RENAULT_NISSAN: /^(RENAULT|NISSAN|DACIA|INFINITI)\b/,
  MERCEDES:       /^(MERCEDES|SMART)\b/,
  BMW:            /^(BMW|MINI)\b/,
  TOYOTA:         /^(TOYOTA|LEXUS)\b/,
  HYUNDAI_KIA:    /^(HYUNDAI|KIA)\b/,
  VOLVO:          /^(VOLVO|GEELY|POLESTAR)\b/,
  FCA:            /^(FIAT|ALFA|LANCIA|JEEP|IVECO|MASERATI)\b/,
  HONDA:          /^HONDA\b/,
  JLR:            /^(JAGUAR|LAND.?ROVER)\b/,
  FORD:           /^FORD\b/,
  OPEL:           /^(OPEL|VAUXHALL)\b/,                 // автономна
  GM:             /^(CHEVROLET|GENERAL MOTORS|GMC|BUICK|CADILLAC)\b/,
  PIAGGIO:        /^PIAGGIO\b/,
  AIXAM:          /^AIXAM\b/,
};
const EXTRA_MFR: Record<string, number[]> = { GM: [753] };

let groupsCache: { mfrToGroups: Map<number, Set<string>>; groupToMfrs: Map<string, Set<number>> } | null = null;
async function buildGroups() {
  if (groupsCache) return groupsCache;
  const makes = await getMakes();
  const mfrToGroups = new Map<number, Set<string>>(); const groupToMfrs = new Map<string, Set<number>>();
  const add = (g: string, id: number) => { (mfrToGroups.get(id) ?? mfrToGroups.set(id, new Set()).get(id)!).add(g); (groupToMfrs.get(g) ?? groupToMfrs.set(g, new Set()).get(g)!).add(id); };
  for (const mk of makes as Array<{ mfrId: number; mfrName?: string; name?: string }>) { const nm = String(mk.mfrName ?? mk.name ?? '').toUpperCase(); for (const [g, re] of Object.entries(GROUP_REGEX)) if (re.test(nm)) add(g, mk.mfrId); }
  for (const [g, ids] of Object.entries(EXTRA_MFR)) for (const id of ids) add(g, id);
  groupsCache = { mfrToGroups, groupToMfrs };
  return groupsCache;
}

// mfrId виробника kType (getLinkageTargets). Кеш процесу.
const kMfrCache = new Map<number, number>();
async function kTypeMfrId(kType: number): Promise<number> {
  if (kMfrCache.has(kType)) return kMfrCache.get(kType)!;
  const { apiKey, provider } = cfg();
  let id = 0;
  try {
    const res = await fetch(`${BASE}${ENDPOINT}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey }, body: JSON.stringify({ getLinkageTargets: { linkageTargetCountry: 'fr', lang: 'fr', provider, linkageTargetIds: { type: 'P', id: kType }, perPage: 1, page: 1 } }) });
    const j = await res.json(); id = j?.linkageTargets?.[0]?.mfrId ?? 0;
  } catch { /* 0 */ }
  kMfrCache.set(kType, id);
  return id;
}

/**
 * Множина «дозволених» mfrId виробників для kType = об'єднання mfrId усіх груп, до яких належить
 * виробник kType. Якщо не згрупований → принаймні власний mfrId (OE тієї ж марки).
 * Спільна OE рахується як OE_BRAND, лише якщо її виробник ∈ цієї множини.
 */
export async function kTypeAllowedConstructors(kType: number): Promise<Set<number>> {
  const { mfrToGroups, groupToMfrs } = await buildGroups();
  const mfr = await kTypeMfrId(kType);
  const allowed = new Set<number>(mfr ? [mfr] : []);
  for (const g of mfrToGroups.get(mfr) ?? []) for (const id of groupToMfrs.get(g) ?? []) allowed.add(id);
  return allowed;
}

// ЧУТЛИВІ категорії (multi-fit) → суворе правило R1 (лише OE_BRAND, без IAM_XREF).
const SENSITIVE_EXACT = new Set(['compresseur-de-climatisation', 'courroie-de-distribution', 'composants-et-courroie-accessoire']);
export function isSensitiveSlug(slug: string | null | undefined): boolean {
  if (!slug) return false;
  return SENSITIVE_EXACT.has(slug) || /frein|embrayage/.test(slug);
}
