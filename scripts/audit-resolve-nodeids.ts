/**
 * Audit : resolveNodeIds retourne-t-il [] pour certains slugs × véhicules ?
 * Usage: npx tsx scripts/audit-resolve-nodeids.ts
 * (env vars chargés depuis .env automatiquement)
 */
import * as dotenv from 'dotenv';
dotenv.config();

import { resolveNodeIds } from '../lib/category-match';

// ── Véhicules de référence (kTypes confirmés du projet) ──────────────────────
const VEHICLES = [
  { ktype: 108006, label: 'Mercedes Classe C T-Model S205' },
  { ktype: 119579, label: 'Mercedes Sprinter B906 219 CDI' },
  { ktype:  32161, label: 'Mercedes Classe E W212'         },
  { ktype:  30942, label: 'Mercedes Sprinter B906 210 CDI' },
  { ktype: 128181, label: 'VW Arteon 3H7/3H8 2.0 TSI'     },
];

// ── Sous-catégories actives avec stock (extrait du catalogue actuel) ──────────
// (slug | parent | nb produits actifs en stock)
const CATEGORIES: Array<{ slug: string; parent: string; count: number }> = [
  { slug: 'arbres-de-transmission-et-diffrentiels',   parent: 'essieu-diffrentiel-transmission', count: 7   },
  { slug: 'barre-stabilisatrice-et-composants-associs', parent: 'suspension', count: 12 },
  { slug: 'batterie',                                  parent: 'electricit',  count: 8   },
  { slug: 'botier-de-filtre-huile',                    parent: 'filtration',  count: 4   },
  { slug: 'bras-de-suspension-et-composants-associs',  parent: 'suspension',  count: 34  },
  { slug: 'capteur-abs',                               parent: 'freinage',    count: 2   },
  { slug: 'capteur-de-temprature-de-liquide-de-refroidissement-et-sonde-de-temprature-de-liquide-de-refroidissement', parent: 'courroie-refroidissement', count: 1 },
  { slug: 'capteurs-relais-units-de-commande',         parent: 'electricit',  count: 7   },
  { slug: 'cardan',                                    parent: 'essieu-diffrentiel-transmission', count: 3 },
  { slug: 'carter-de-distribution',                    parent: 'moteur',      count: 2   },
  { slug: 'collecteur-dadmission',                     parent: 'moteur',      count: 2   },
  { slug: 'composants-de-direction',                   parent: 'direction1',  count: 27  },
  { slug: 'composants-de-ladmission',                  parent: 'moteur',      count: 3   },
  { slug: 'composants-de-recirculation-des-gaz-dchappement', parent: 'moteur', count: 4 },
  { slug: 'composants-dembrayage',                     parent: 'embrayage-bote-de-vitesse', count: 3 },
  { slug: 'composants-et-courroie-accessoire',         parent: 'courroie-refroidissement', count: 17 },
  { slug: 'composants-lectriques-de-la-climatisation', parent: 'climatisation', count: 1 },
  { slug: 'compresseur-de-climatisation',              parent: 'climatisation', count: 14 },
  { slug: 'coupelle-damortisseur',                     parent: 'amortissement', count: 4  },
  { slug: 'courroie-de-distribution',                  parent: 'courroie-refroidissement', count: 10 },
  { slug: 'culbuteur',                                 parent: 'moteur',       count: 3   },
  { slug: 'disques-de-frein',                          parent: 'freinage',     count: 10  },
  { slug: 'dmarreur',                                  parent: 'electricit',   count: 4   },
  { slug: 'dtendeur-de-climatisation',                 parent: 'climatisation', count: 1  },
  { slug: 'etrier-de-frein',                           parent: 'freinage',     count: 5   },
  { slug: 'filtre-de-transmission-automatique',        parent: 'filtration',   count: 13  },
  { slug: 'filtre-dhabitacle',                         parent: 'filtration',   count: 200 },
  { slug: 'filtres-air',                               parent: 'filtration',   count: 141 },
  { slug: 'filtres-carburant',                         parent: 'filtration',   count: 111 },
  { slug: 'filtres-huiles',                            parent: 'filtration',   count: 104 },
  { slug: 'injecteur',                                 parent: 'moteur',       count: 16  },
  { slug: 'intercooler',                               parent: 'moteur',       count: 1   },
  { slug: 'joint',                                     parent: 'moteur',       count: 13  },
  { slug: 'joint-de-cache-culbuteurs',                 parent: 'moteur',       count: 5   },
  { slug: 'joint-dtanchit-arbre-cames',                parent: 'moteur',       count: 2   },
  { slug: 'joint-dtanchit-vilebrequin',                parent: 'moteur',       count: 3   },
  { slug: 'joints-rotule-et-composants-associs',       parent: 'suspension',   count: 12  },
  { slug: 'kit-de-rparation-trier-de-frein',           parent: 'freinage',     count: 6   },
  { slug: 'kit-de-vidange-dhuile-pour-transmission-automatique', parent: 'filtration', count: 14 },
  { slug: 'kit-dembrayage-et-volant-moteur',           parent: 'embrayage-bote-de-vitesse', count: 2 },
  { slug: 'plaquettes-de-frein',                       parent: 'freinage',     count: 181 },
  { slug: 'plaquettes-de-frein-de-stationnement',      parent: 'freinage',     count: 7   },
  { slug: 'pompe-eau-et-composants',                   parent: 'courroie-refroidissement', count: 2 },
  { slug: 'poulie-damper-vilebrequin',                 parent: 'moteur',       count: 1   },
  { slug: 'rcepteur-dembrayage',                       parent: 'embrayage-bote-de-vitesse', count: 4 },
  { slug: 'roulement-de-roue-et-moyeu-de-roue',        parent: 'essieu-diffrentiel-transmission', count: 3 },
  { slug: 'soufflet-de-cardan',                        parent: 'essieu-diffrentiel-transmission', count: 3 },
  { slug: 'support-moteur',                            parent: 'moteur',       count: 11  },
  { slug: 'thermostat-deau-et-botier-du-thermostat',   parent: 'courroie-refroidissement', count: 1 },
  { slug: 'vase-dexpansion-liquide-de-refroidissement', parent: 'courroie-refroidissement', count: 3 },
  // Quelques slugs moins courants à vérifier
  { slug: 'amortisseur',                               parent: 'amortissement', count: 1  },
  { slug: 'alternateur',                               parent: 'electricit',   count: 1   },
  { slug: 'durite-de-refroidissement',                 parent: 'courroie-refroidissement', count: 2 },
  { slug: 'rservoirs-de-carburant-et-composants-associs', parent: 'carrosserie', count: 1 },
  { slug: 'compresseur-de-suspension-pneumatique',     parent: 'suspension',   count: 1   },
  { slug: 'kit-de-protection-damortisseur-et-bute-lastique-de-suspension', parent: 'amortissement', count: 1 },
  { slug: 'botier-papillon',                           parent: 'moteur',       count: 1   },
  { slug: 'refroidisseur-dhuile',                      parent: 'moteur',       count: 1   },
];

type Result = { slug: string; count: number; resolved: number[]; isEmpty: boolean };

async function resolveFor(ktype: number, slug: string): Promise<number[]> {
  try {
    const { nodeIds } = await resolveNodeIds(ktype, slug);
    return nodeIds;
  } catch {
    return [];
  }
}

async function main() {
  console.log(`\nAudit resolveNodeIds — ${VEHICLES.length} véhicules × ${CATEGORIES.length} catégories`);
  console.log(`= ${VEHICLES.length * CATEGORIES.length} combinaisons\n`);

  // Résultats par slug : combien de véhicules retournent []
  const slugStats = new Map<string, { empty: number; total: number; count: number }>();

  for (const v of VEHICLES) {
    process.stdout.write(`\n[kType ${v.ktype}] ${v.label}\n`);
    
    const results: Result[] = [];
    // Traitement séquentiel pour ne pas surcharger le cache/TecDoc
    for (const cat of CATEGORIES) {
      const nodeIds = await resolveFor(v.ktype, cat.slug);
      results.push({ slug: cat.slug, count: cat.count, resolved: nodeIds, isEmpty: nodeIds.length === 0 });
      
      const key = cat.slug;
      if (!slugStats.has(key)) slugStats.set(key, { empty: 0, total: 0, count: cat.count });
      const s = slugStats.get(key)!;
      s.total++;
      if (nodeIds.length === 0) s.empty++;
    }
    
    const emptyCount = results.filter(r => r.isEmpty).length;
    console.log(`  [] : ${emptyCount}/${results.length} slugs non résolus`);
    results
      .filter(r => r.isEmpty)
      .forEach(r => console.log(`    ❌ ${r.slug} (${r.count} produits)`));
  }

  // ── Tableau récapitulatif ────────────────────────────────────────────────────
  console.log('\n\n══════════════════════════════════════════════════════════════');
  console.log('SLUGS À RISQUE — résolvent [] sur au moins 1 véhicule');
  console.log('(trié par: fréquence d\'échec desc, puis nb produits desc)');
  console.log('══════════════════════════════════════════════════════════════');
  console.log('Slug'.padEnd(55) + 'Échec'.padStart(6) + '  Produits');

  const atRisk = [...slugStats.entries()]
    .filter(([, s]) => s.empty > 0)
    .sort((a, b) => b[1].empty - a[1].empty || b[1].count - a[1].count);

  for (const [slug, s] of atRisk) {
    const pct = `${s.empty}/${s.total}`;
    console.log(`${slug.slice(0,54).padEnd(55)}${pct.padStart(6)}  ${s.count}`);
  }

  console.log(`\nTotal slugs à risque : ${atRisk.length}/${CATEGORIES.length}`);
  console.log(`Total produits affectés : ${atRisk.reduce((sum, [,s]) => sum + s.count, 0)}`);

  // ── Cas parfaits (jamais []) ─────────────────────────────────────────────────
  const perfect = [...slugStats.entries()].filter(([, s]) => s.empty === 0);
  console.log(`\nSlugs toujours résolus (${perfect.length}) : ${perfect.map(([s]) => s).join(', ')}`);
}

main().catch(e => { console.error(e); process.exit(1); });
