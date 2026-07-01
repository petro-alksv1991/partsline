/**
 * PARTIE 2 (3.1) — construit lib/category-generic-articles.json : pour chaque catégorie à nodeId
 * figé (SLUG_NODEID_OVERRIDE), les genericArticleId « attendus » = récurrents dans les articles du
 * node (le type de pièce légitime de la catégorie), indépendant du vocabulaire texte.
 * 1 kType suffit (le genericArticleId d'un node est stable entre véhicules) → panel d'essai.
 * LECTURE SEULE (hors écriture du fichier de référence). Usage : DATABASE_URL=<prod> npx tsx scripts/build-category-generic-articles.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { writeFileSync } from 'fs';
import { SLUG_NODEID_OVERRIDE } from '../lib/category-match';
const EP = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '') + '/services/TecdocToCatDLB.jsonEndpoint';
const KEY = process.env.TECDOC_API_KEY!, PID = Number(process.env.TECDOC_PROVIDER_ID);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let last = 0; async function throttle() { const w = 300 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); }
const PANEL = [59067, 32870, 119852, 7069, 15644]; // VL VW, LCV MB, IT, premium, PSA — couvre tous segments

async function fetchGeneric(kt: number, nodes: number[]): Promise<Map<number, number>> {
  await throttle();
  const body = { getArticles: { provider: PID, articleCountry: 'FR', lang: 'fr', perPage: 300, page: 1, linkageTargetId: kt, linkageTargetType: 'P', assemblyGroupNodeIds: nodes, includeGenericArticles: true } };
  const tally = new Map<number, number>();
  try {
    const r = await fetch(EP, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(body) });
    if (!r.ok) return tally;
    const j = await r.json() as { articles?: Array<{ genericArticles?: Array<{ genericArticleId?: number }> }> };
    for (const a of j.articles ?? []) { const g = a.genericArticles?.[0]?.genericArticleId; if (g) tally.set(g, (tally.get(g) ?? 0) + 1); }
  } catch { /* ignore */ }
  return tally;
}

async function main() {
  const entries = Object.entries(SLUG_NODEID_OVERRIDE).filter(([, ids]) => ids.length > 0);
  console.log(`Catégories à nodeId figé : ${entries.length}\n`);
  const out: Record<string, number[]> = {};
  let done = 0;
  for (const [slug, nodes] of entries) {
    done++;
    let tally = new Map<number, number>();
    for (const kt of PANEL) { tally = await fetchGeneric(kt, nodes); if (tally.size > 0) break; }
    // genericArticleId « attendus » = récurrents (≥3 articles) ; sinon top 5 si peu d'articles.
    let expected = [...tally.entries()].filter(([, c]) => c >= 3).map(([g]) => g);
    if (expected.length === 0) expected = [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([g]) => g);
    out[slug] = expected.sort((a, b) => a - b);
    if (done % 15 === 0) process.stdout.write(`  …${done}/${entries.length}\n`);
  }
  writeFileSync('lib/category-generic-articles.json', JSON.stringify(out, null, 0) + '\n');
  const nonEmpty = Object.values(out).filter(a => a.length > 0).length;
  console.log(`\n✓ lib/category-generic-articles.json : ${Object.keys(out).length} catégories (${nonEmpty} avec genericArticleId attendus)`);
  console.log('Exemples :', Object.entries(out).slice(0, 6).map(([s, a]) => `${s}=[${a.slice(0, 4).join(',')}]`).join(' | '));
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
