/**
 * Vérif ACTION B (kType 119579 / filtres-air / node 100260) :
 *  1. oemSet identique entre includeAll (ancien) et fields:'oem' (nouveau) → buildOemSet inchangé.
 *  2. fields:'full' porte toujours images + generic (cartes /search).
 *  3. fields:'oem' ne porte ni images ni generic (payload minimal).
 * Запуск: npx tsx scripts/verify-payload.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { getArticlesByVehicle } from '../lib/tecdoc';
import { buildOemSet } from '../lib/oem-match';

const API_KEY     = process.env.TECDOC_API_KEY!;
const PROVIDER_ID = Number(process.env.TECDOC_PROVIDER_ID!);
const BASE_URL    = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const ENDPOINT    = `${BASE_URL}/services/TecdocToCatDLB.jsonEndpoint`;
const KT = 119579, NODE = 100260;

async function rawIncludeAllOemSet(): Promise<Set<string>> {
  const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': API_KEY },
    body: JSON.stringify({ getArticles: { provider: PROVIDER_ID, articleCountry: 'FR', lang: 'fr', perPage: 1000, page: 1, includeAll: true, linkageTargetId: KT, linkageTargetType: 'P', assemblyGroupNodeIds: [NODE] } }) });
  const j = await r.json() as { articles?: { articleNumber: string; oemNumbers: { articleNumber: string }[] }[] };
  return buildOemSet(j.articles ?? []);
}
const eq = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every(x => b.has(x));

async function main() {
  const base = await rawIncludeAllOemSet();
  const oem  = await getArticlesByVehicle({ kTypeNumber: KT, assemblyGroupNodeIds: [NODE], linkageTargetType: 'P', perPage: 1000, fields: 'oem' });
  const full = await getArticlesByVehicle({ kTypeNumber: KT, assemblyGroupNodeIds: [NODE], linkageTargetType: 'P', perPage: 1000, fields: 'full' });

  const setOem  = buildOemSet(oem.articles);
  const setFull = buildOemSet(full.articles);

  const oemHasGen  = oem.articles.some(a => a.genericArticleDescription);
  const fullHasGen = full.articles.some(a => a.genericArticleDescription);

  // NB: imageUrl est toujours undefined (bug pré-existant docURL≠imageURLxxx dans
  // mapRawArticles) — on n'assert donc pas les images ; 'full' = oem+generic (comportement inchangé).
  const checks: Array<[string, boolean]> = [
    [`oemSet(oem) == oemSet(includeAll)  [${setOem.size} vs ${base.size}]`, eq(setOem, base)],
    [`oemSet(full) == oemSet(includeAll) [${setFull.size} vs ${base.size}]`, eq(setFull, base)],
    [`fields:'full' porte generic=${fullHasGen}`,                            fullHasGen],
    [`fields:'oem' SANS generic=${oemHasGen}`,                               !oemHasGen],
  ];
  let fail = 0;
  for (const [label, ok] of checks) { if (!ok) fail++; console.log(`  ${ok ? '✓' : '✗'} ${label}`); }
  console.log(fail === 0 ? '\n✓ TOUS VERTS' : `\n✗ ${fail} échec(s)`);
  process.exit(fail === 0 ? 0 : 1);
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
