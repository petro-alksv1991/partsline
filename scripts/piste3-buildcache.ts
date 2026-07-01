/**
 * PISTE 3 — ÉTAPE 3.1 : construit le cache mfrName → statut qualité TecDoc (PDS/CDS) via
 * getBrands(includeDataSupplierStatus). Écrit lib/tecdoc-brand-status.json (chargé une fois par
 * route.ts, aucun appel réseau au runtime). Clé = mfrName MAJUSCULE. Usage : npx tsx scripts/piste3-buildcache.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { writeFileSync } from 'fs';
const EP = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '') + '/services/TecdocToCatDLB.jsonEndpoint';
const KEY = process.env.TECDOC_API_KEY!, PID = Number(process.env.TECDOC_PROVIDER_ID);

async function main() {
  const r = await fetch(EP, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify({ getBrands: { provider: PID, articleCountry: 'FR', lang: 'fr', includeDataSupplierStatus: true } }) });
  const j = await r.json() as { data?: any; status?: number };
  const list: any[] = j.data?.array ?? (Array.isArray(j.data) ? j.data : []);
  const map: Record<string, string> = {};
  let pds = 0, cds = 0;
  for (const b of list) {
    const cert = b?.dataSupplierStatus?.certificationType;
    if (!b.mfrName || (cert !== 'PDS' && cert !== 'CDS')) continue; // on ne stocke que PDS/CDS (none = absent)
    map[String(b.mfrName).toUpperCase().trim()] = cert;
    if (cert === 'PDS') pds++; else cds++;
  }
  writeFileSync('lib/tecdoc-brand-status.json', JSON.stringify(map, null, 0) + '\n');
  console.log(`getBrands=${list.length} | PDS=${pds} CDS=${cds} | écrit lib/tecdoc-brand-status.json (${Object.keys(map).length} marques)`);
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
