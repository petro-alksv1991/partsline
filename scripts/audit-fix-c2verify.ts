/**
 * Correction 2 — ÉTAPE C (lecture seule) : la réf nettoyée est-elle LIÉE à ≥1 kType du panel ?
 * Test direct de linkage : searchType=1 (OE) ou 0 (article) + linkageTargetId=kType > 0.
 * Usage : DATABASE_URL=<prod> npx tsx scripts/audit-fix-c2verify.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const EP = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '') + '/services/TecdocToCatDLB.jsonEndpoint';
const KEY = process.env.TECDOC_API_KEY!, PID = Number(process.env.TECDOC_PROVIDER_ID);
let last = 0; async function throttle() { const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); }

const PANEL = [32870, 119579, 29747, 15965, 59067, 106635, 128181, 117840, 15644, 23383, 20418, 31537, 11200, 7069, 136030, 132326, 3741, 733, 132955, 108006, 119852, 33279, 19977, 19255, 55337, 138701, 113674, 19050, 11130, 28507, 59730, 108851, 152503];

async function linked(ref: string, st: 0 | 1, kt: number): Promise<number> {
  for (let i = 0; i < 3; i++) {
    await throttle();
    try {
      const body = { getArticles: { provider: PID, articleCountry: 'FR', lang: 'fr', perPage: 2, page: 1, searchQuery: ref, searchType: st, searchMatchType: 'exact', linkageTargetId: kt, linkageTargetType: 'P' } };
      const r = await fetch(EP, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(body) });
      if (!r.ok) { await sleep(500 * (i + 1)); continue; }
      const j = await r.json() as { totalMatchingArticles?: number; articles?: unknown[] };
      return j.totalMatchingArticles ?? j.articles?.length ?? 0;
    } catch { await sleep(500 * (i + 1)); }
  }
  return -1;
}

const CASES: Array<{ id: number; ref: string; st: 0 | 1 }> = [
  { id: 4915, ref: 'A6421880480', st: 1 },
  { id: 4729, ref: 'HU71151X', st: 0 },
];

async function main() {
  for (const c of CASES) {
    const hits: number[] = [];
    for (const kt of PANEL) { if ((await linked(c.ref, c.st, kt)) > 0) hits.push(kt); }
    console.log(`#${c.id} "${c.ref}" (searchType=${c.st}) lié à ${hits.length} kType(s) du panel : ${hits.join(', ') || 'aucun'}`);
  }
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
