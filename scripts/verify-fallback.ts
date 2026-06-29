/**
 * Перевірка механізму динамічного fallback (без route, прямий виклик резолвера).
 * Симулює сценарій багів 3/4 ДО фіксу: figé nodeId [100411] → 0 артикулів на VW,
 * потім resolveNodeIdsDynamic на реальному дереві véhicule має знайти робочі nodeId.
 *
 * Запуск: npx tsx scripts/verify-fallback.ts
 */

import * as dotenv from 'dotenv';
dotenv.config();
import { resolveNodeIdsDynamic } from '../lib/category-match';
import { getArticlesByVehicle } from '../lib/tecdoc';

const STALE_FROZEN = [100411]; // ancien override courroie-de-distribution, mort sur VW

async function check(label: string, ktype: number, slug: string) {
  const frozen = await getArticlesByVehicle({ kTypeNumber: ktype, assemblyGroupNodeIds: STALE_FROZEN, linkageTargetType: 'P', perPage: 1000 })
    .catch(() => ({ articles: [], totalMatchingArticles: 0 }));
  console.log(`\n${label} (kType ${ktype})`);
  console.log(`  figé [100411] → ${frozen.totalMatchingArticles} articles  ${frozen.totalMatchingArticles === 0 ? '(déclenche le fallback)' : ''}`);

  const dyn = await resolveNodeIdsDynamic(ktype, slug, 'P');
  const recovered = await getArticlesByVehicle({ kTypeNumber: ktype, assemblyGroupNodeIds: dyn.nodeIds, linkageTargetType: 'P', perPage: 1000 })
    .catch(() => ({ articles: [], totalMatchingArticles: 0 }));
  console.log(`  dynamic → nodeIds=[${dyn.nodeIds.join(',')}] via=${dyn.via}`);
  console.log(`           "${dyn.bestMatch}"`);
  console.log(`           re-fetch → ${recovered.totalMatchingArticles} articles  ${recovered.totalMatchingArticles > 0 ? '✓ récupéré' : '✗ ÉCHEC'}`);
  return frozen.totalMatchingArticles === 0 && recovered.totalMatchingArticles > 0;
}

async function main() {
  console.log('═══ VÉRIFICATION FALLBACK DYNAMIQUE ═══');
  const ok1 = await check('Passat B8', 106635, 'courroie-de-distribution');
  const ok2 = await check('Golf VII',  59067,  'courroie-de-distribution');
  const allOk = ok1 && ok2;
  console.log(`\n═══ ${allOk ? 'FALLBACK OK ✓ (figé 0 → dynamique récupère)' : 'FALLBACK KO ✗'} ═══`);
  process.exit(allOk ? 0 : 1);
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
