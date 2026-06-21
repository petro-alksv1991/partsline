/**
 * Diagnostic Layer 1 — vérifie les 3 overrides SLUG_NODEID_OVERRIDE
 *
 * Pour chaque nodeId, liste les articles TecDoc (kType=119579) et leur
 * genericArticleDescription pour juger si le proxy est acceptable.
 *
 * Usage :
 *   NODE_TLS_REJECT_UNAUTHORIZED=0 \
 *   DATABASE_URL=<prod> \
 *   TECDOC_API_KEY=<key> \
 *   TECDOC_PROVIDER_ID=25902 \
 *   npx tsx scripts/diag-layer1-overrides.ts
 */

import { getArticlesByVehicle } from '../lib/tecdoc';

const KTYPE = 119579; // Sprinter 214 CDI W906 (EL-443-MM)

const OVERRIDES = [
  {
    slug: 'composants-lectriques-de-la-climatisation',
    nodeId: 100243,
    nodeLabel: 'Climatisation (générale)',
    question: 'Composants électriques vs pièces mécaniques (compresseur, condenseur) ?',
  },
  {
    slug: 'rservoir-de-liquide-de-direction-assiste',
    nodeId: 100199,
    nodeLabel: 'Crémaillère/pompe direction',
    question: 'Réservoirs présents, ou uniquement crémaillères/pompes ?',
  },
  {
    slug: 'capteur-de-temprature-de-liquide-de-refroidissement-et-sonde-de-temprature-de-liquide-de-refroidissement',
    nodeId: 100874,
    nodeLabel: 'Module refroidissement',
    question: 'Capteurs de température inclus, ou surtout radiateurs/ventilateurs ?',
  },
];

async function main() {
  for (const o of OVERRIDES) {
    console.log(`\n${'═'.repeat(70)}`);
    console.log(`Slug  : ${o.slug}`);
    console.log(`NodeId: ${o.nodeId} — "${o.nodeLabel}"`);
    console.log(`? ${o.question}`);
    console.log('─'.repeat(70));

    const result = await getArticlesByVehicle({
      kTypeNumber:          KTYPE,
      assemblyGroupNodeIds: o.nodeId,
      articleCountry:       'FR',
      lang:                 'fr',
      page:                 1,
      perPage:              100,
    }).catch(e => { console.error('  TecDoc error:', e.message); return { articles: [], totalMatchingArticles: 0 }; });

    console.log(`Total articles TecDoc : ${result.totalMatchingArticles}`);

    // Compte les genericArticleDescription uniques et leur fréquence
    const freq = new Map<string, number>();
    for (const a of result.articles) {
      const k = a.genericArticleDescription ?? '(null)';
      freq.set(k, (freq.get(k) ?? 0) + 1);
    }

    // Tri par fréquence décroissante
    const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]);

    console.log(`\nTypes d'articles (${sorted.length} types uniques) — par fréquence :`);
    for (const [desc, cnt] of sorted) {
      console.log(`  [×${String(cnt).padStart(3)}]  ${desc}`);
    }

    // 5 exemples concrets avec articleNumber + mfrName
    console.log(`\n5 exemples d'articles :`);
    const sample = result.articles.slice(0, 5);
    for (const a of sample) {
      console.log(`  ${a.mfrName.padEnd(16)} ${a.articleNumber.padEnd(20)} — ${a.genericArticleDescription}`);
    }

    // OEM cross-refs sur les 3 premiers pour évaluer la qualité du proxy
    console.log(`\nOEM cross-refs des 3 premiers articles :`);
    for (const a of result.articles.slice(0, 3)) {
      const oems = a.oemNumbers.slice(0, 6).map(o => o.articleNumber).join(', ');
      console.log(`  ${a.mfrName} ${a.articleNumber} → OEM: ${oems || '(aucun)'}`);
    }
  }

  console.log(`\n${'═'.repeat(70)}`);
  console.log('Diagnostic terminé.');
}

main().catch(console.error);
