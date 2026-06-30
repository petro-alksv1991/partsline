/**
 * Тест non-régression nodeId → артикули TecDoc.
 *
 * Прогоняє РЕАЛЬНУ таблицю overrides через resolveNodeIds (ловить регресії в
 * SLUG_NODEID_OVERRIDE), потім getArticlesByVehicle і стверджує:
 *   - 4 виправлені баги Andrij повертають > 0 артикулів;
 *   - câble de frein à main містить підтверджені референси;
 *   - 3 категорії з високим стоком не зламані.
 *
 * Конвенція repo: assertion-скрипт tsx (немає test-runner). Exit ≠ 0 при провалі.
 * Запуск: npx tsx scripts/test-nodeids-regression.ts
 */

import * as dotenv from 'dotenv';
dotenv.config();
import { resolveNodeIds } from '../lib/category-match';
import { getArticlesByVehicle } from '../lib/tecdoc';
import { normalize } from '../lib/oem-match';

interface Case {
  label:        string;
  ktype:        number;
  slug:         string;
  mustContain?: string[]; // нормалізовані refs, що мають бути серед articleNumber|oemNumbers
}

const CASES: Case[] = [
  // ── 4 баги Andrij ──────────────────────────────────────────────────────────
  { label: 'Bug 2 — câble frein à main (Sprinter 32870)', ktype: 32870, slug: 'cble-de-frein-main',
    mustContain: ['1987482032', 'K13406'] },
  { label: 'Bug 3 — kit distribution (Passat B8 106635)', ktype: 106635, slug: 'courroie-de-distribution' },
  { label: 'Bug 4 — kit distribution (Golf VII 59067)',   ktype: 59067,  slug: 'courroie-de-distribution' },
  // Bug 1 : couche TecDoc saine (≠ bug node) — на figé override має бути > 0.
  { label: 'Bug 1 — kit vidange BVA (Sprinter 32870)',    ktype: 32870, slug: 'kit-de-vidange-d-huile-pour-transmission-automatique' },
  // ── Audit multi-segment 2026-06-29 — nouvel override ───────────────────────
  { label: 'Audit — joints-de-collecteur-d-echappement (Sprinter 32870)', ktype: 32870, slug: 'joints-de-collecteur-d-echappement' },
  // ── Finalisation post-freeze 2026-06-30 — overrides corrigés (vrais nœuds) ──
  { label: 'Post-freeze — embrayage-magntique [100354] (Sprinter 32870)', ktype: 32870, slug: 'embrayage-magntique' },
  { label: 'Post-freeze — joint-de-turbo [100244,100392] (Sprinter 32870)', ktype: 32870, slug: 'joint-de-turbo' },
  // ── Chantier tambour-de-frein 2026-06-30 — nouvelle catégorie ──────────────
  // node 100033 « Tambour de frein » sur le Doblo 119852 (56 art.) ; doit contenir
  // les réfs OE FIAT du FEBI 183929 (ex. 52015297) — preuve que c'est bien le tambour.
  { label: 'Tambour — tambour-de-frein [100033] (Doblo 119852)', ktype: 119852, slug: 'tambour-de-frein',
    mustContain: ['52015297'] },
  // ── Régression catégories à fort stock (Sprinter 119579) ───────────────────
  { label: 'Régression — filtres-air (119579)',           ktype: 119579, slug: 'filtres-air' },
  { label: 'Régression — plaquettes-de-frein (119579)',   ktype: 119579, slug: 'plaquettes-de-frein' },
  { label: 'Régression — roulement-de-roue (119579)',     ktype: 119579, slug: 'roulement-de-roue-et-moyeu-de-roue' },
];

async function main() {
  console.log('═══ TEST NON-RÉGRESSION nodeId → TecDoc ═══\n');
  let failures = 0;

  for (const c of CASES) {
    const { nodeIds, via } = await resolveNodeIds(c.ktype, c.slug);
    if (nodeIds.length === 0) {
      console.log(`  ✗ ${c.label}\n      resolveNodeIds → [] (via=${via})`);
      failures++;
      continue;
    }

    const res = await getArticlesByVehicle({
      kTypeNumber: c.ktype, assemblyGroupNodeIds: nodeIds, linkageTargetType: 'P', perPage: 1000,
    }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));

    const issues: string[] = [];
    if (res.totalMatchingArticles === 0) issues.push('0 article TecDoc');

    if (c.mustContain) {
      const present = new Set<string>();
      for (const a of res.articles) {
        present.add(normalize(a.articleNumber));
        for (const o of a.oemNumbers) present.add(normalize(o.articleNumber));
      }
      const missing = c.mustContain.filter(r => !present.has(normalize(r)));
      if (missing.length > 0) issues.push(`refs absentes: ${missing.join(', ')}`);
    }

    if (issues.length === 0) {
      console.log(`  ✓ ${c.label}\n      nodeIds=[${nodeIds.join(',')}] via=${via} → ${res.totalMatchingArticles} articles`);
    } else {
      console.log(`  ✗ ${c.label}\n      nodeIds=[${nodeIds.join(',')}] via=${via} → ${issues.join(' | ')}`);
      failures++;
    }
  }

  console.log(`\n═══ ${failures === 0 ? 'TOUS VERTS ✓' : `${failures} ÉCHEC(S) ✗`} ═══`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
