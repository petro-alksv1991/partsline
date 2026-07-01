/**
 * PISTE 1 — ÉTAPE 1.2 : mesurer le referenceTypeKey de la réf OE qui causait chaque faux positif
 * (47 occurrences batch 1+2). Pour chaque (ref, kType, nodeIds) : getArticles searchType=1 (OE)
 * filtré par kType+node, includeAll → lire le referenceTypeKey/Description de l'entrée oemNumbers
 * == ref, dans les articles SOURCES du node (ceux qui polluent l'oemSet). LECTURE SEULE.
 * Usage : npx tsx scripts/piste1-measure.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { writeFileSync } from 'fs';
const EP = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '') + '/services/TecdocToCatDLB.jsonEndpoint';
const KEY = process.env.TECDOC_API_KEY!, PID = Number(process.env.TECDOC_PROVIDER_ID);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let last = 0; async function throttle() { const w = 330 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); }
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

const NODES: Record<string, number[]> = {
  bras: [100208], direction: [100199, 100012, 100594, 100591], barre: [100573, 100210],
  rotule: [100581], cardan: [100062, 100805, 100703], culbuteur: [100424], kitprot: [100371],
};
// [productId, kType, slugKey, refs[]] — 47 occurrences (docs/full-qa-report*.md)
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

// searchType=1 (OE) filtré kType+node, includeAll → referenceTypeKey des entrées oemNumbers==ref.
async function keyOf(ref: string, kt: number, nodes: number[]): Promise<{ keys: string[]; descs: string[]; nSrc: number }> {
  for (let i = 0; i < 3; i++) {
    await throttle();
    try {
      const body = { getArticles: { provider: PID, articleCountry: 'FR', lang: 'fr', perPage: 50, page: 1, searchQuery: ref, searchType: 1, searchMatchType: 'exact', linkageTargetId: kt, linkageTargetType: 'P', assemblyGroupNodeIds: nodes, includeAll: true } };
      const r = await fetch(EP, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(body) });
      if (!r.ok) { await sleep(500 * (i + 1)); continue; }
      const j = await r.json() as { articles?: any[] };
      const keys = new Set<string>(), descs = new Set<string>(); let nSrc = 0;
      for (const a of j.articles ?? []) for (const o of a.oemNumbers ?? []) if (norm(o.articleNumber) === norm(ref)) { nSrc++; keys.add(String(o.referenceTypeKey ?? 'absent')); if (o.referenceTypeDescription) descs.add(o.referenceTypeDescription); }
      return { keys: [...keys], descs: [...descs], nSrc };
    } catch { await sleep(500 * (i + 1)); }
  }
  return { keys: ['__err'], descs: [], nSrc: -1 };
}

async function main() {
  console.log('PISTE 1 — ÉTAPE 1.2 : referenceTypeKey des réfs FP (47 occurrences)\n');
  const rows: any[] = [];
  const keyDist = new Map<string, number>(); // clé "représentative" par occurrence (min key trouvée)
  for (const [pid, kt, sk, refs] of OCC) {
    const nodes = NODES[sk];
    const allKeys = new Set<string>(), allDescs = new Set<string>(); let anySrc = 0;
    for (const ref of refs) { const r = await keyOf(ref, kt, nodes); r.keys.forEach(k => allKeys.add(k)); r.descs.forEach(d => allDescs.add(d)); anySrc += Math.max(0, r.nSrc); }
    // clé représentative = la plus "franche" présente (1 prioritaire) — c'est elle qui déclenche le match
    const ks = [...allKeys].filter(k => k !== 'absent' && k !== '__err');
    const rep = ks.includes('1') ? '1' : (ks.sort()[0] ?? (allKeys.has('absent') ? 'absent' : '__err'));
    keyDist.set(rep, (keyDist.get(rep) ?? 0) + 1);
    rows.push({ pid, kt, slug: sk, refs, keys: [...allKeys], descs: [...allDescs], nSrc: anySrc, rep });
    console.log(`  #${pid}×${kt} ${sk} [${refs.join(',')}] → keys={${[...allKeys].join(',')}} rep=${rep} src=${anySrc} ${[...allDescs].join('|')}`);
  }
  console.log('\n── DISTRIBUTION (clé représentative par occurrence) ──');
  for (const [k, n] of [...keyDist.entries()].sort()) console.log(`  key=${k} : ${n}/47`);
  const franc = keyDist.get('1') ?? 0;
  console.log(`\n→ referenceTypeKey='1' (match franc) : ${franc}/47 | ≠1 : ${47 - franc}/47`);
  console.log(franc > 23 ? '→ MAJORITÉ franc (=1) → hypothèse REJETÉE (le filtre ne bloquerait pas les FP)' : '→ MAJORITÉ ≠1 → hypothèse CONFIRMÉE (filtre pertinent)');
  writeFileSync('docs/.piste1-measure.json', JSON.stringify({ rows, keyDist: [...keyDist.entries()] }, null, 2));
  console.log('✓ docs/.piste1-measure.json');
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
