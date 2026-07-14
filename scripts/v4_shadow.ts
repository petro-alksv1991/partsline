/**
 * V4 SHADOW-DIFF — порівнює V3 (classifyStockBinary) з V4 (classifyStockV4) на тестових авто.
 * Джерело стоку = /tmp/allstock.tsv (активний прод-сток, те саме джерело, що й builder). ЖОДНОЇ DB (cache.ts
 * толерує відсутність DB → прямий build). ЖОДНОГО VIS (kType задані). READ-ONLY.
 *
 * Використання: npx tsx scripts/v4_shadow.ts [vehicles.json]
 *   vehicles.json = [{ "plate":"...", "kType":31536, "cats":["filtres-carburant", ...] }, ...]
 *   cats пропущено → усі категорії, наявні в стоку.
 * Виходи: audit_logs/v4_shadow.jsonl (diffs) + docs/V4_SHADOW_DIFF.md (зведення).
 */
import 'dotenv/config';
import { readFileSync, writeFileSync, appendFileSync } from 'fs';
import { classifyStockBinary, classifyStockV4 } from '../lib/matching/apply';
import { getEngineIds } from '../lib/matching/engine';
import { resolveNodeIds } from '../lib/category-match';
import { isSensitiveSlug } from '../lib/matching/constructor-groups';
import { genericIdsForSlug } from '../lib/matching/generic-ids';

type Row = { id: number; sku: string; code: string; crossCode: string; title: string };
const LOG = 'audit_logs/v4_shadow.jsonl';
const COUNTS = 'audit_logs/v4_shadow_counts.jsonl';   // компактні лічильники по кожному combo (для рівня надійності)
const SHOWN = 'audit_logs/v4_shadow_shown.jsonl';     // SKU показані V4 по кожному combo (для негативних сентинелей)
const stamp = new Date().toISOString();

function loadStock(): Map<string, Row[]> {
  const byCat = new Map<string, Row[]>();
  const lines = readFileSync('/tmp/allstock.tsv', 'utf8').trim().split('\n');
  lines.forEach((l, i) => {
    const c = l.split('\t');
    const cat = c[0] ?? '';
    const row: Row = { id: i + 1, sku: c[1] ?? '', code: c[1] ?? '', crossCode: c[2] ?? '', title: c[3] ?? '' };
    (byCat.get(cat) ?? byCat.set(cat, []).get(cat)!).push(row);
  });
  return byCat;
}

async function main() {
  const cfgPath = process.argv[2] ?? 'docs/v4_shadow_vehicles.json';
  const vehicles: { plate?: string; kType: number; cats?: string[] }[] = JSON.parse(readFileSync(cfgPath, 'utf8'));
  const byCat = loadStock();
  writeFileSync(LOG, JSON.stringify({ ts: stamp, SESSION: 'V4 shadow', db: 'AUCUN (stock=/tmp/allstock.tsv)', vis: 'AUCUN' }) + '\n');
  writeFileSync(COUNTS, '');
  writeFileSync(SHOWN, '');

  const summary: string[] = [];
  summary.push(`# V4 shadow-diff V3 vs V4 — ${stamp}\n`);
  summary.push('Chemin de chaque diff tagué (v4_pair / v3_fallback / excluded_chemistry). Source stock = stock prod actif.\n');
  let totGain = 0, totLoss = 0, totDiff = 0;

  for (const v of vehicles) {
    const cats = v.cats ?? [...byCat.keys()];
    const engineIds = await getEngineIds(v.kType).catch(() => [] as number[]);
    const perVeh: string[] = [];
    for (const slug of cats) {
      const stock = byCat.get(slug) ?? [];
      if (!stock.length) continue;
      const { nodeIds } = await resolveNodeIds(v.kType, slug).catch(() => ({ nodeIds: [] as number[] }));
      const opts = { engineIds, sensitiveOf: () => isSensitiveSlug(slug), genericIdsOf: () => genericIdsForSlug(slug) };
      const [v3, v4] = await Promise.all([
        classifyStockBinary(v.kType, nodeIds, stock, opts),
        classifyStockV4(v.kType, nodeIds, stock, slug, opts),
      ]);
      const v3map = new Map(v3.map(r => [r.product.id, r.decision]));
      const v3vis = v3.filter(r => r.decision.compatible).length;
      const v4vis = v4.filter(r => r.decision.compatible).length;
      const diffs: any[] = [];
      for (const r of v4) {
        const v3d = v3map.get(r.product.id);
        const a = v3d?.compatible ?? false;
        const b = r.decision.compatible;
        if (a !== b) {
          const d = { kType: v.kType, plate: v.plate, slug, id: r.product.id, sku: stock.find(s => s.id === r.product.id)?.sku,
                      v3: a, v4: b, path: r.path, v4channel: r.channel ?? null, v3reason: v3d?.reason ?? null,
                      dir: b && !a ? 'GAIN(v4 montre)' : 'PERTE(v4 cache)' };
          diffs.push(d);
          appendFileSync(LOG, JSON.stringify(d) + '\n');
          if (b && !a) totGain++; else totLoss++;
        }
      }
      totDiff += diffs.length;
      // compteurs par combo (для розрахунку рівня надійності): v3_shown, confirmés-liés (∩V4), non-confirmés, FN
      const v3only = diffs.filter(d => d.dir.startsWith('PERTE')).length;   // V3 показує, V4 (linkage) ні = кандидат FP
      const v4only = diffs.filter(d => d.dir.startsWith('GAIN')).length;    // V4 (linkage) показує, V3 ні = кандидат FN
      appendFileSync(COUNTS, JSON.stringify({ kType: v.kType, plate: v.plate, slug,
        v3_shown: v3vis, v4_shown: v4vis, confirmed: v3vis - v3only, fp_candidate: v3only, fn_candidate: v4only }) + '\n');
      // SKU montrés par V4 (compatibles) — pour les sentinelles négatives (FP doit être ABSENT de cette liste)
      const shownSkus = v4.filter(r => r.decision.compatible).map(r => stock.find(s => s.id === r.product.id)?.sku).filter(Boolean);
      appendFileSync(SHOWN, JSON.stringify({ kType: v.kType, slug, shown: shownSkus }) + '\n');
      if (v3vis !== v4vis || diffs.length) {
        perVeh.push(`  - **${slug}** : V3=${v3vis} → V4=${v4vis} (Δ${v4vis - v3vis}) · diffs=${diffs.length}` +
          diffs.slice(0, 12).map(d => `\n      · ${d.dir} ${d.sku} [${d.path}]`).join(''));
      }
    }
    summary.push(`## ${v.plate ?? ''} kt${v.kType}`);
    summary.push(perVeh.length ? perVeh.join('\n') : '  (aucun écart V3/V4)');
    summary.push('');
  }
  summary.push(`\n---\n**Totaux** : diffs=${totDiff} · GAIN (V4 montre, V3 cachait)=${totGain} · PERTE (V4 cache, V3 montrait)=${totLoss}`);
  writeFileSync('docs/V4_SHADOW_DIFF.md', summary.join('\n'), 'utf8');
  console.log(`\nSHADOW terminé · diffs=${totDiff} gain=${totGain} perte=${totLoss} · docs/V4_SHADOW_DIFF.md + ${LOG}`);
}

main().catch(e => { console.error(e); process.exit(1); });
