/**
 * MESURE FN-CAPS — quantifie l'exposition aux plafonds du transport Pegasus (HARD_ARTICLE_CAP=5000)
 * sur une grille (kTypes × catégories). C'est « le chiffre qui manque au dossier » : combien de combos
 * ont un set de vérité v3_fallback TRONQUÉ (→ FN structurels invisibles) ?
 *
 * READ-ONLY : réutilise le code prod EXACT (resolveNodeIds + fetchLinkedArticleSet) → mesure = réalité.
 * Aucune écriture DB/override. CONSOMME du quota TecDoc (~pages × combos) → lancer depuis un contexte
 * avec .env (machine user / console DO), séquentiel, --limit en garde-fou.
 *
 * Usage :
 *   npx tsx scripts/v4_measure_caps.ts --ktypes 12345,67890 --slugs plaquettes-de-frein,filtres-air
 *   npx tsx scripts/v4_measure_caps.ts --ktypes-file panel.csv --all-overrides --limit 200 --out caps.csv
 * (panel.csv : une colonne, un kType par ligne ; --all-overrides = les ~125 slugs figés, coûteux.)
 *
 * Sortie CSV : kType,slug,nodeIds,pArticles,mArticles,mExtra,pages,truncatedHard
 * + résumé : combos tronqués / total → si ~0 %, le dossier « licence offline pour les caps » est clos.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolveNodeIds, SLUG_NODEID_OVERRIDE, UNIVERSAL_CATEGORIES } from '../lib/category-match';
import { fetchLinkedArticleSet, getEngineIds } from '../lib/matching/engine';

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}
const has = (name: string): boolean => process.argv.includes(`--${name}`);

async function main(): Promise<void> {
  const ktypes = new Set<number>();
  for (const t of (arg('ktypes') ?? '').split(',')) { const n = parseInt(t, 10); if (Number.isFinite(n)) ktypes.add(n); }
  const file = arg('ktypes-file');
  if (file) for (const ln of readFileSync(file, 'utf8').split(/\r?\n/)) { const n = parseInt(ln.trim(), 10); if (Number.isFinite(n)) ktypes.add(n); }
  const universals = new Set<string>(UNIVERSAL_CATEGORIES as readonly string[]);
  const slugs = has('all-overrides')
    ? Object.keys(SLUG_NODEID_OVERRIDE).filter(s => SLUG_NODEID_OVERRIDE[s].length > 0 && !universals.has(s))
    : (arg('slugs') ?? '').split(',').map(s => s.trim()).filter(Boolean);
  const limit = parseInt(arg('limit') ?? '500', 10);
  if (!ktypes.size || !slugs.length) {
    console.error('Usage : --ktypes 111,222 (ou --ktypes-file panel.csv) --slugs a,b (ou --all-overrides) [--limit N] [--out caps.csv]');
    process.exit(2);
  }

  const rows: string[] = ['kType,slug,nodeIds,pArticles,mArticles,mExtra,pages,truncatedHard'];
  let done = 0, truncated = 0, skipped = 0;
  for (const kType of ktypes) {
    const engineIds = await getEngineIds(kType).catch(() => [] as number[]);
    for (const slug of slugs) {
      if (done >= limit) break;
      const { nodeIds } = await resolveNodeIds(kType, slug).catch(() => ({ nodeIds: [] as number[] }));
      if (!nodeIds.length) { skipped++; continue; }        // slug non applicable à ce véhicule
      try {
        const set = await fetchLinkedArticleSet(kType, nodeIds, { engineIds });
        const m = set.meta;
        if (m.truncatedHard) truncated++;
        rows.push(`${kType},${slug},"${nodeIds.join(' ')}",${m.pArticles},${m.mArticles},${m.mExtra},${m.pages},${m.truncatedHard}`);
        done++;
        if (m.truncatedHard) console.log(`⚠ TRONQUÉ kType=${kType} slug=${slug} p=${m.pArticles} m=${m.mArticles}`);
      } catch (e) {
        rows.push(`${kType},${slug},"${nodeIds.join(' ')}",,,,,ERROR`);
        console.error(`erreur kType=${kType} slug=${slug}:`, (e as Error).message);
      }
    }
  }

  const out = arg('out');
  if (out) writeFileSync(out, rows.join('\n'));
  else console.log(rows.join('\n'));
  const pct = done ? ((100 * truncated) / done).toFixed(2) : '0';
  console.log(`\n=== RÉSUMÉ : ${truncated}/${done} combos tronqués (${pct} %) · ${skipped} non applicables ===`);
  console.log(truncated === 0
    ? '→ AUCUNE troncature sur la grille : les caps Pegasus ne causent pas de FN mesurable ici — dossier offline non justifié par ce motif.'
    : '→ Troncatures détectées : croiser avec la population v3_fallback de ces catégories pour chiffrer les FN réels.');
}

main().catch(e => { console.error(e); process.exit(1); });
