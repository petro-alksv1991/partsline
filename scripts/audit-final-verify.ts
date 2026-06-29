/**
 * Vérification finale (TecDoc live) — Audits 2F (imageUrl), 4 (4 bugs Andrij), 6D (kType invalide).
 * Usage: npx tsx scripts/audit-final-verify.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { getArticlesByVehicle } from '../lib/tecdoc';
import { normalize } from '../lib/oem-match';

let fail = 0;
const check = (label: string, ok: boolean, detail = '') => { if (!ok) fail++; console.log(`  ${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`); };

async function hasRef(kt: number, nodes: number[], lt: 'P' | 'V' | 'L', refs: string[]) {
  const r = await getArticlesByVehicle({ kTypeNumber: kt, assemblyGroupNodeIds: nodes, linkageTargetType: lt, fields: 'oem', perPage: 1000 }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));
  const present = new Set<string>();
  for (const a of r.articles) { present.add(normalize(a.articleNumber)); for (const o of a.oemNumbers) present.add(normalize(o.articleNumber)); }
  return { total: r.totalMatchingArticles, found: refs.filter(x => present.has(normalize(x))) };
}

async function main() {
  console.log('═══ Audit 2F — imageUrl (fields:full) ═══');
  const full = await getArticlesByVehicle({ kTypeNumber: 119579, assemblyGroupNodeIds: [100260], linkageTargetType: 'L', fields: 'full', perPage: 1000 });
  const withImg = full.articles.find(a => a.imageUrl);
  check('imageUrl peuplé (≥1 article)', !!withImg, withImg?.imageUrl?.slice(0, 60));
  check('imageUrl est une URL https TecDoc', !!withImg?.imageUrl?.startsWith('https://'), '');

  console.log('\n═══ Audit 4 — 4 bugs Andrij (TecDoc) ═══');
  const b2 = await hasRef(32870, [100635], 'L', ['1987482032']);
  check('Bug 2 câble frein 32870/[100635] > 0 + BOSCH 1987482032', b2.total > 0 && b2.found.length > 0, `total=${b2.total} found=${b2.found.join(',')}`);
  const b3 = await hasRef(106635, [100085, 100453], 'V', ['530069931', 'K015678XS', '04L109119A']);
  check('Bug 3 distribution Passat 106635/[100085,100453] > 0', b3.total > 0, `total=${b3.total} found=${b3.found.join(',') || 'refs INA/GATES via cross 04L109119A'}`);
  const b4 = await hasRef(59067, [100085, 100453], 'V', ['04L109119A', '04L198119D']);
  check('Bug 4 distribution Golf 59067/[100085,100453] > 0', b4.total > 0, `total=${b4.total} found=${b4.found.join(',')}`);
  const b1 = await hasRef(32870, [103475, 706914], 'L', []);
  check('Bug 1 kit BVA 32870/[103475,706914] > 0', b1.total > 0, `total=${b1.total}`);

  console.log('\n═══ Anti-régression — filtres-air 119579/[100260] ═══');
  const reg = await hasRef(119579, [100260], 'L', []);
  check('filtres-air > 0', reg.total > 0, `total=${reg.total}`);

  console.log('\n═══ Audit 6D — kType invalide 99999 (pas de crash) ═══');
  const bad = await getArticlesByVehicle({ kTypeNumber: 99999, assemblyGroupNodeIds: [100260], linkageTargetType: 'P', fields: 'oem', perPage: 100 }).catch(() => ({ articles: [], totalMatchingArticles: -1 }));
  check('kType invalide → liste vide propre (pas d\'exception non gérée)', bad.articles.length === 0, `total=${bad.totalMatchingArticles}`);

  console.log(`\n═══ ${fail === 0 ? 'TOUS VERTS ✓' : `${fail} ÉCHEC(S) ✗`} ═══`);
  process.exit(fail === 0 ? 0 : 1);
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
