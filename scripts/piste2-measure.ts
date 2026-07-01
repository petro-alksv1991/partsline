/**
 * PISTE 2 — ÉTAPE 2.2 : articleStatusId des ARTICLES SOURCES qui polluent l'oemSet (ceux dont
 * oemNumbers contient la réf FP) pour chaque occurrence. misc.articleStatusId/Description inline.
 * Un statut « obsolète/remplacé » corrèle-t-il avec les faux positifs ? LECTURE SEULE.
 * Usage : npx tsx scripts/piste2-measure.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { writeFileSync } from 'fs';
const EP = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '') + '/services/TecdocToCatDLB.jsonEndpoint';
const KEY = process.env.TECDOC_API_KEY!, PID = Number(process.env.TECDOC_PROVIDER_ID);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let last = 0; async function throttle() { const w = 330 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); }
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

const NODES: Record<string, number[]> = { bras: [100208], direction: [100199, 100012, 100594, 100591], barre: [100573, 100210], rotule: [100581], cardan: [100062, 100805, 100703], culbuteur: [100424], kitprot: [100371] };
const OCC: Array<[number, number, keyof typeof NODES, string[]]> = [
  [42, 59067, 'bras', ['8K0407505R']], [73, 59067, 'bras', ['5N0407152']], [76, 59067, 'bras', ['5N0407151']],
  [73, 106635, 'bras', ['5N0407152']], [76, 106635, 'bras', ['5N0407151']], [73, 128181, 'bras', ['5N0407152']],
  [76, 128181, 'bras', ['5N0407151']], [278, 132326, 'bras', ['4F0407151A', '4F0407151']],
  [45, 32870, 'direction', ['4F0422831']], [45, 15965, 'direction', ['4F0422831']], [45, 59067, 'direction', ['4F0422831']],
  [45, 106635, 'direction', ['4F0422831']], [45, 128181, 'direction', ['4F0422831']], [82, 23383, 'direction', ['3812F4']],
  [45, 31537, 'direction', ['4F0422831']],
  [4913, 32870, 'barre', ['2D0411041A', '9013230285']], [4913, 119579, 'barre', ['2D0411041A', '9013230285']],
  [4913, 15965, 'barre', ['2D0411041A', '9013230285']], [4717, 117840, 'barre', ['508778']], [4717, 31537, 'barre', ['508778']],
  [4911, 7069, 'barre', ['2D0411052']], [4717, 132326, 'barre', ['9809045780']], [4827, 3741, 'barre', ['546180002R']],
  [4845, 3741, 'barre', ['546180002R']], [5025, 733, 'barre', ['517857', '9670239580']],
  [60, 23383, 'rotule', ['9803434080', '3637430']], [425, 59067, 'cardan', ['1K0407272EK', '1K0407272RR']],
  [5017, 32870, 'culbuteur', ['SU001A3049']], [5017, 119579, 'culbuteur', ['SU001A3049']],
  [42, 138701, 'bras', ['8K0407505R']], [73, 138701, 'bras', ['5N0407152']], [76, 138701, 'bras', ['5N0407151']],
  [75, 108851, 'bras', ['3520V2']], [45, 19977, 'direction', ['4F0422831']], [45, 55337, 'direction', ['4F0422831']],
  [45, 138701, 'direction', ['4F0422831']], [4827, 119852, 'barre', ['546180002R']], [4845, 119852, 'barre', ['546180002R']],
  [4717, 19050, 'barre', ['508778']], [4827, 19050, 'barre', ['546180002R']], [4845, 19050, 'barre', ['546180002R']],
  [4942, 11130, 'barre', ['4419291']], [4846, 11130, 'barre', ['4419291']], [60, 119852, 'rotule', ['352538']],
  [5017, 108006, 'culbuteur', ['SU001A3049']], [5017, 55337, 'culbuteur', ['SU001A3049']],
  [4957, 113674, 'kitprot', ['503370', '525431']],
];

async function post(body: any): Promise<any> { for (let i = 0; i < 3; i++) { await throttle(); try { const r = await fetch(EP, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(body) }); if (!r.ok) { await sleep(500 * (i + 1)); continue; } return await r.json(); } catch { await sleep(500 * (i + 1)); } } return { __err: true }; }

async function main() {
  // Key Table 73 pour le doc.
  const kt73 = await post({ getKeyValues: { provider: PID, lang: 'fr', keyTableId: 73 } });
  console.log('Key Table 73 (statuts article) :', JSON.stringify(kt73.data ?? kt73.keyValues ?? kt73).slice(0, 400));

  console.log('\nPISTE 2 — ÉTAPE 2.2 : articleStatusId des articles sources par occurrence\n');
  const statusDist = new Map<string, number>(); // statut représentatif par occurrence
  const rows: any[] = [];
  for (const [pid, kt, sk, refs] of OCC) {
    const nodes = NODES[sk];
    const statuses = new Map<string, number>(); const descs = new Set<string>();
    for (const ref of refs) {
      const j = await post({ getArticles: { provider: PID, articleCountry: 'FR', lang: 'fr', perPage: 50, page: 1, searchQuery: ref, searchType: 1, searchMatchType: 'exact', linkageTargetId: kt, linkageTargetType: 'P', assemblyGroupNodeIds: nodes, includeAll: true } });
      for (const a of j.articles ?? []) {
        if (!(a.oemNumbers ?? []).some((o: any) => norm(o.articleNumber) === norm(ref))) continue; // article source = porte la réf
        const sid = String(a.misc?.articleStatusId ?? 'absent');
        statuses.set(sid, (statuses.get(sid) ?? 0) + 1);
        if (a.misc?.articleStatusDescription) descs.add(`${sid}:${a.misc.articleStatusDescription}`);
      }
    }
    // statut représentatif = "pire" (non-Normal prioritaire) : si un source est obsolète, c'est notable
    const ids = [...statuses.keys()].filter(s => s !== 'absent');
    const nonNormal = ids.filter(s => s !== '1');
    const rep = nonNormal.length ? nonNormal.sort()[0] : (ids.includes('1') ? '1' : 'absent');
    statusDist.set(rep, (statusDist.get(rep) ?? 0) + 1);
    rows.push({ pid, kt, slug: sk, statuses: [...statuses.entries()], rep });
    console.log(`  #${pid}×${kt} ${sk} → statuts={${[...statuses.entries()].map(([s, n]) => `${s}×${n}`).join(',')}} rep=${rep} ${[...descs].join('|')}`);
  }
  console.log('\n── DISTRIBUTION (statut représentatif par occurrence) ──');
  for (const [s, n] of [...statusDist.entries()].sort()) console.log(`  statut=${s} : ${n}/47`);
  const normalOnly = (statusDist.get('1') ?? 0) + (statusDist.get('absent') ?? 0);
  console.log(`\n→ Normal(1)+absent : ${normalOnly}/47 | obsolète/remplacé (≠1) : ${47 - normalOnly}/47`);
  console.log(normalOnly > 23 ? '→ MAJORITÉ Normal/absent → aucune corrélation → hypothèse REJETÉE' : '→ MAJORITÉ obsolète/remplacé → corrélation → hypothèse CONFIRMÉE');
  writeFileSync('docs/.piste2-measure.json', JSON.stringify({ kt73: kt73.data ?? kt73, rows, statusDist: [...statusDist.entries()] }, null, 2));
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
