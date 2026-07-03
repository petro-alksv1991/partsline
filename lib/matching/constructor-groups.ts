/**
 * MATCHING_V2 (bascule binaire) — groupes constructeur PAR mfrId (jamais par string) + sensibilité catégorie.
 * Corrections (audit BINARY_REPORT) :
 *   - Opel/Vauxhall = groupe AUTONOME (retiré de PSA et de GM) : leurs OE ne matchent qu'Opel/Vauxhall.
 *   - GENERAL MOTORS (mfrId 753) ajouté au groupe GM.
 * Résolution : getMakes() (liste marques TecDoc) → mfrId. Cache process.
 */
import { getMakes } from '../tecdoc';

const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const ENDPOINT = '/services/TecdocToCatDLB.jsonEndpoint';
function cfg() { const apiKey = process.env.TECDOC_API_KEY; const provider = parseInt(process.env.TECDOC_PROVIDER_ID ?? '', 10); if (!apiKey || Number.isNaN(provider)) throw new Error('TECDOC creds manquants'); return { apiKey, provider }; }

// Groupes par expression sur le nom de marque (résolus en mfrId via getMakes). + ajouts explicites de mfrId.
const GROUP_REGEX: Record<string, RegExp> = {
  PSA:            /^(CITRO[ËE]N|PEUGEOT|DS)\b/,          // Opel retiré → groupe autonome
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
  OPEL:           /^(OPEL|VAUXHALL)\b/,                 // autonome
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

// mfrId constructeur d'un kType (getLinkageTargets). Cache process.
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
 * Ensemble des mfrId constructeurs « autorisés » pour un kType = union des mfrId de tous les groupes
 * auxquels appartient le constructeur du kType. Si non groupé → au moins son propre mfrId (OE même-marque).
 * Une OE partagée compte pour OE_BRAND ssi son constructeur ∈ cet ensemble.
 */
export async function kTypeAllowedConstructors(kType: number): Promise<Set<number>> {
  const { mfrToGroups, groupToMfrs } = await buildGroups();
  const mfr = await kTypeMfrId(kType);
  const allowed = new Set<number>(mfr ? [mfr] : []);
  for (const g of mfrToGroups.get(mfr) ?? []) for (const id of groupToMfrs.get(g) ?? []) allowed.add(id);
  return allowed;
}

// Catégories SENSIBLES (multi-fit) → règle stricte R1 (OE_BRAND seul, pas d'IAM_XREF).
const SENSITIVE_EXACT = new Set(['compresseur-de-climatisation', 'courroie-de-distribution', 'composants-et-courroie-accessoire']);
export function isSensitiveSlug(slug: string | null | undefined): boolean {
  if (!slug) return false;
  return SENSITIVE_EXACT.has(slug) || /frein|embrayage/.test(slug);
}
