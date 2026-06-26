/**
 * Recherche des nodeIds TecDoc corrects pour les cas WRONG/NEEDS_OVERRIDE/TOO_MANY du Groupe C.
 * Cherche par mot-clé dans l'union de facets des 6 kTypes.
 *
 * Usage: NODE_TLS_REJECT_UNAUTHORIZED=0 npx tsx scripts/find-nodeid-candidates.ts
 */
import * as dotenv from 'dotenv';
dotenv.config();

import { getAssemblyGroupFacets } from '../lib/tecdoc';
import { normalizeWords, wordMatchScore } from '../lib/category-match';

const KTYPES = [108006, 119579, 32161, 30942, 128181, 136030];

// Cas à investiguer : { label, keywords à chercher dans les noms TecDoc }
const SEARCHES: Array<{ label: string; keywords: string[]; context: string }> = [
  // WRONG
  { label: 'refroidisseur-d-huile',         keywords: ['huile', 'refroidisseur', 'huil'],  context: 'Oil cooler — 100393 est intercooler AIR, chercher refroidisseur HUILE' },
  // NEEDS_OVERRIDE (trouver le nodeId précis)
  { label: 'barre-stabilisatrice',          keywords: ['stabilisatrice', 'stabilisateur', 'antiroulis', 'stabiliz'], context: '100601/100603 = "Barre de connexion" → chercher stabilisatrice/stabilisateur' },
  { label: 'dtendeur-de-climatisation',     keywords: ['detendeur', 'expansion', 'valve', 'climatisation', 'clim'],  context: '100243=Climatisation trop large → chercher détendeur/valve expansion' },
  { label: 'compresseur-clim-candidats',    keywords: ['compresseur'],                      context: 'Confirmer 100354 vs 100391 — sont-ils identiques ou distincts ?' },
  // TOO_MANY (trouver le nodeId précis parmi les 5-16 retournés)
  { label: 'pompe-eau',                     keywords: ['pompe', 'eau', 'water'],             context: 'parmi 14 nodeIds "pompe" — trouver "Pompe à eau" spécifique' },
  { label: 'capteur-abs',                   keywords: ['abs', 'roue', 'vitesse', 'wheel', 'speed'], context: 'parmi 12 nodeIds "capteur" — trouver "Capteur ABS" ou "vitesse de roue"' },
  { label: 'pompe-lave-glace',              keywords: ['lave', 'glace', 'washer', 'pompe'],  context: 'parmi 5 nodeIds essuie-glaces — trouver "Pompe lave-glace" précis' },
  { label: 'silent-bloc-essieu',            keywords: ['silent', 'bloc', 'palier', 'coussinet', 'bush', 'essieu'], context: 'parmi 6 nodeIds — trouver silent bloc/palier essieu' },
  { label: 'cable-frein-main',              keywords: ['cable', 'câble', 'frein', 'stationnement', 'parking', 'main'], context: 'parmi 16 nodeIds freinage — trouver câble frein de stationnement' },
  // APPROX à vérifier plus précisément
  { label: 'courroie-accessoire',           keywords: ['courroie', 'poly', 'trapez', 'accessoire', 'belt', 'drive'], context: 'composants-et-courroie-accessoire — chercher courroie poly-V/trapézoïdale' },
  { label: 'joint-spi-differentiel',        keywords: ['spi', 'radial', 'differentiel', 'pont', 'joint'], context: '100379=Couvercle/joint — vérifier nodeId joint spi pont arrière' },
  { label: 'soufflet-cardan',              keywords: ['soufflet', 'cardan', 'homocinetique', 'manchon', 'boot'], context: '100074="Soufflet" — vérifier si couvre soufflet cardan' },
];

async function main() {
  // Construit l'union de toutes les facets
  console.log('Agrégation facets (6 kTypes)...');
  const facetMap = new Map<number, string>();
  for (const kt of KTYPES) {
    const facets = await getAssemblyGroupFacets(kt, 'P', 'FR', 'fr').catch(() => []);
    for (const f of facets) {
      if (!facetMap.has(f.assemblyGroupNodeId)) facetMap.set(f.assemblyGroupNodeId, f.assemblyGroupName);
    }
  }
  console.log(`Union : ${facetMap.size} nodeIds distincts\n`);

  const allFacets = [...facetMap.entries()].map(([id, name]) => ({ id, name }));

  for (const { label, keywords, context } of SEARCHES) {
    console.log(`\n── ${label} ──────────────────────────────────────────────────────`);
    console.log(`   Context: ${context}`);

    // Cherche toutes les facets contenant au moins un keyword
    const hits: Array<{ id: number; name: string; score: number }> = [];
    for (const { id, name } of allFacets) {
      const nameLow = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      const hasKw = keywords.some(kw => nameLow.includes(kw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')));
      if (!hasKw) continue;
      // Score = fraction de keywords trouvés
      const score = keywords.filter(kw => nameLow.includes(kw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''))).length / keywords.length;
      hits.push({ id, name, score });
    }

    // Trie par score desc puis par nom
    hits.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

    if (hits.length === 0) {
      console.log('   → Aucun candidat trouvé');
    } else {
      const top = hits.slice(0, 12);
      for (const h of top) {
        const stars = '★'.repeat(Math.round(h.score * 3));
        console.log(`   ${stars.padEnd(4)} nodeId=${h.id.toString().padEnd(8)} "${h.name}"`);
      }
      if (hits.length > 12) console.log(`   … et ${hits.length - 12} autres`);
    }
  }

  // Vérifie aussi les 3 key mismatches SLUG_SYNONYMS
  console.log('\n\n══════════════════════════════════════════════════════════════════════');
  console.log('VÉRIFICATION KEY MISMATCHES SLUG_SYNONYMS supplémentaires');
  console.log('══════════════════════════════════════════════════════════════════════');

  const MISMATCH_CHECK = [
    { dbSlug: 'rcepteur-d-embrayage',        synonymKey: 'rcepteur-dembrayage',        synonym: 'commande embrayage',     expectedNodeId: 100079 },
    { dbSlug: 'composants-de-l-admission',   synonymKey: 'composants-de-ladmission',   synonym: 'collecteur admission',   expectedNodeId: 100386 },
    { dbSlug: 'kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension', synonymKey: 'kit-de-protection-damortisseur-et-bute-lastique-de-suspension', synonym: 'coupelle suspension amortisseur', expectedNodeId: 100371 },
  ];

  const synWords = (s: string) => normalizeWords(s);
  for (const m of MISMATCH_CHECK) {
    const synW = synWords(m.synonym);
    let bestScore = 0, bestId = 0, bestName = '';
    for (const f of allFacets) {
      const sc = wordMatchScore(synW, normalizeWords(f.name));
      if (sc > bestScore) { bestScore = sc; bestId = f.id; bestName = f.name; }
    }
    const match = bestScore >= 0.6 ? '✓ MATCHERAIT' : '✗ Score trop bas';
    console.log(`\n  DB slug     : ${m.dbSlug}`);
    console.log(`  SYNONYMS key: ${m.synonymKey}  ← MISMATCH`);
    console.log(`  Synonym     : "${m.synonym}"`);
    console.log(`  Score best  : ${bestScore.toFixed(3)} → ${bestId} "${bestName}"`);
    console.log(`  Verdict     : ${match} (seuil 0.6) — expectedNodeId=${m.expectedNodeId}`);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
