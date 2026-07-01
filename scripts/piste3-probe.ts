/**
 * PISTE 3 — sonde #2 : trouver la méthode/params corrects pour le statut fournisseur (CDS/PDS).
 */
import * as dotenv from 'dotenv'; dotenv.config();
const EP = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '') + '/services/TecdocToCatDLB.jsonEndpoint';
const KEY = process.env.TECDOC_API_KEY!, PID = Number(process.env.TECDOC_PROVIDER_ID);
async function post(body: any): Promise<any> {
  const r = await fetch(EP, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(body) });
  const txt = await r.text();
  try { return JSON.parse(txt); } catch { return { __raw: txt.slice(0, 300) }; }
}
async function main() {
  const attempts: any[] = [
    { getBrands: { provider: PID, lang: 'fr', includeDataSupplierStatus: true } },
    { getBrands: { provider: PID, articleCountry: 'FR', lang: 'fr', includeDataSupplierStatus: true } },
    { getSuppliers: { provider: PID, lang: 'fr', includeDataSupplierStatus: true } },
    { getDataSuppliers: { provider: PID, lang: 'fr' } },
    { getManufacturers: { provider: PID, lang: 'fr', linkingTargetType: 'A' } },
    { getBrands: { provider: PID } },
  ];
  for (const body of attempts) {
    const j = await post(body);
    const method = Object.keys(body)[0];
    const keys = j && typeof j === 'object' ? Object.keys(j).join(',') : '?';
    const arr = j.brands ?? j.suppliers ?? j.dataSuppliers ?? j.manufacturers ?? j.data?.array ?? j.array ?? [];
    const list = Array.isArray(arr) ? arr : (arr?.array ?? []);
    console.log(`\n${method}(${Object.keys(body[method]).join(',')}) → keys=[${keys}] status=${j.status} statusText=${JSON.stringify(j.statusText)} count=${list.length}`);
    if (list.length) { for (const b of list.slice(0, 3)) console.log('   ', JSON.stringify(b).slice(0, 200)); }
    if (j.__raw) console.log('   raw:', j.__raw);
  }
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
