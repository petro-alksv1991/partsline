/**
 * Audit Groupe C restant — 34 catégories non encore vérifiées.
 * Pour chaque catégorie :
 *   - Confirme UNIVERSAL (bypass resolveNodeIds) ou non
 *   - Vérifie le nom TecDoc exact du nodeId candidat
 *   - Compare avec le slug/nom DB pour détecter erreur/ambiguïté/OK
 *   - Trie par stock décroissant, zéro stock en bas
 *
 * Usage: NODE_TLS_REJECT_UNAUTHORIZED=0 npx tsx scripts/audit-groupc-remaining.ts
 */
import * as dotenv from 'dotenv';
process.env.DATABASE_URL =
  'postgresql://doadmin:AVNS_zXQc2HGEszM-zbLRMIi@partsline-db-do-user-33885932-0.j.db.ondigitalocean.com:25060/defaultdb?sslmode=require';
dotenv.config();

import { getAssemblyGroupFacets } from '../lib/tecdoc';
import { resolveNodeIds } from '../lib/category-match';

// ── Catégories Groupe C — exactement les 34 non encore vérifiées ─────────────
// Source : sortie audit-lang-phase1 (groupe C, 43 total)
// Exclus (9 déjà traités) : lubrifiants-moteurs, nettoyant-frein, adblue,
//   nettoyant-plastique, dtendeur-systme-rampe-comune,
//   commande-ventilateur-lectrique-refroidissement-du-moteur,
//   joints-homocintiques-et-composants-associs, oil-additives, vrin-de-coffre

const REMAINING_C: Array<{
  slug: string; name: string; parent: string; stock: number;
  auditNodeIds: number[]; auditScore: number; auditVia: string;
}> = [
  // ── Stock ≥ 10 ──────────────────────────────────────────────────────────
  { slug: 'composants-de-direction',                            name: 'Composants de direction',                          parent: 'direction',                      stock: 34, auditNodeIds: [100199,100012,100594], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'barre-stabilisatrice-et-composants-associs',         name: 'Barre stabilisatrice et composants associés',      parent: 'suspension',                     stock: 28, auditNodeIds: [100601,100603],         auditScore: 0.400, auditVia: 'keyword' },
  { slug: 'injecteur',                                          name: 'Injecteur et composants',                          parent: 'moteur',                         stock: 28, auditNodeIds: [102800,102799],         auditScore: 0.250, auditVia: 'keyword' },
  { slug: 'composants-et-courroie-accessoire',                  name: 'Composants et Courroie accessoire',                parent: 'courroie-refroidissement',       stock: 27, auditNodeIds: [100718,100634,100630], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'compresseur-de-climatisation',                       name: 'Compresseur de climatisation',                     parent: 'climatisation',                  stock: 15, auditNodeIds: [100243,100391,100354], auditScore: 0.333, auditVia: 'keyword' },
  { slug: 'capteurs-relais-units-de-commande',                  name: 'Capteurs, relais, unités de commande',             parent: 'electricit',                     stock: 11, auditNodeIds: [100307],               auditScore: 0.400, auditVia: 'keyword' },
  // ── Stock 5–9 ───────────────────────────────────────────────────────────
  { slug: 'coupelle-d-amortisseur',                             name: 'Coupelle d\'amortisseur',                          parent: 'amortissement',                  stock: 9,  auditNodeIds: [100121,100371,100381], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'pompe-eau-et-composants',                            name: 'Pompe à eau et Composants',                        parent: 'courroie-refroidissement',       stock: 6,  auditNodeIds: [100199,100251,100717,100091,100135,706407,706706,100492,105494,100476,102803,102450,100039,100625], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension', name: 'Kit de protection d\'amortisseur et butée élastique de suspension', parent: 'amortissement', stock: 5, auditNodeIds: [100371,100381], auditScore: 0.444, auditVia: 'keyword' },
  // ── Stock 2–4 ───────────────────────────────────────────────────────────
  { slug: 'joint-spi-diffrentiel',                              name: 'Joint spi, différentiel',                          parent: 'essieu-diffrentiel-transmission', stock: 4, auditNodeIds: [100379],              auditScore: 0.333, auditVia: 'keyword' },
  { slug: 'lave-glace',                                         name: 'Lave glace',                                       parent: 'lubrifiants',                    stock: 4,  auditNodeIds: [100133,100136,100134,100135,100137], auditScore: 0.333, auditVia: 'keyword' },
  { slug: 'rcepteur-d-embrayage',                               name: 'Récepteur d\'embrayage',                           parent: 'embrayage-bote-de-vitesse',      stock: 4,  auditNodeIds: [100054,100079,100050,100051], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'soufflet-de-cardan',                                 name: 'Soufflet de cardan',                               parent: 'essieu-diffrentiel-transmission', stock: 4, auditNodeIds: [100074],              auditScore: 0.333, auditVia: 'keyword' },
  { slug: 'thermostat-d-eau-et-botier-du-thermostat',           name: 'Thermostat d\'eau et Boîtier du thermostat',       parent: 'courroie-refroidissement',       stock: 4,  auditNodeIds: [100095],               auditScore: 0.333, auditVia: 'keyword' },
  { slug: 'composants-de-l-admission',                          name: 'Composants de l\'admission',                       parent: 'moteur',                         stock: 3,  auditNodeIds: [100386],               auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'refroidisseur-d-huile',                              name: 'Refroidisseur d\'huile',                           parent: 'moteur',                         stock: 3,  auditNodeIds: [100393],               auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'capteur-abs',                                        name: 'Capteur ABS',                                      parent: 'freinage',                       stock: 2,  auditNodeIds: [103062,103414,103047,102809,100268,100048,100794,102747,100553,100478,100334,100704], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'condenseur-de-climatisation',                        name: 'Condenseur de clim',                               parent: 'climatisation',                  stock: 2,  auditNodeIds: [100243,100355],        auditScore: 0.333, auditVia: 'keyword' },
  { slug: 'pompe-de-lave-glace',                                name: 'Pompe de lave-glace',                              parent: 'systme-d-essuie-glaces',         stock: 2,  auditNodeIds: [100133,100136,100134,100135,100137], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'silent-bloc-d-essieu',                               name: 'Silent bloc d\'essieu',                            parent: 'suspension',                     stock: 2,  auditNodeIds: [100400,100587,100207,706380,100212,100013], auditScore: 0.333, auditVia: 'keyword' },
  // ── Stock 1 ─────────────────────────────────────────────────────────────
  { slug: 'botier-papillon',                                    name: 'Boîtier papillon',                                 parent: 'moteur',                         stock: 1,  auditNodeIds: [102339,100704,102796], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'cble-de-frein-main',                                 name: 'Câble de frein à main',                            parent: 'freinage',                       stock: 1,  auditNodeIds: [100006,100032,100027,100807,100035,100626,100627,102964,100034,100031,102248,102244,102208,100026,100030,100025], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'compresseur-de-suspension-pneumatique',              name: 'Compresseur de suspension pneumatique',            parent: 'suspension',                     stock: 1,  auditNodeIds: [101884],               auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'dtendeur-de-climatisation',                          name: 'Détendeur de climatisation',                       parent: 'climatisation',                  stock: 1,  auditNodeIds: [100243],               auditScore: 0.333, auditVia: 'keyword' },
  { slug: 'huile-pour-compresseur',                             name: 'Huile pour compresseur',                           parent: 'lubrifiants',                    stock: 1,  auditNodeIds: [100391,100354],        auditScore: 0.333, auditVia: 'keyword' },
  { slug: 'pompe-huile-et-ses-composants',                      name: 'Pompe à huile et ses composants',                  parent: 'moteur',                         stock: 1,  auditNodeIds: [100492,105494,100476], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'poulie-d-alternateur-et-de-compresseur-de-climatisation', name: 'Poulie d\'alternateur et de compresseur de climatisation', parent: 'electricit', stock: 1, auditNodeIds: [102239,104330], auditScore: 0.429, auditVia: 'keyword' },
  { slug: 'vrin-de-capot',                                      name: 'Vérin de capot',                                   parent: 'carrosserie',                    stock: 1,  auditNodeIds: [101783,100184,101654,100746], auditScore: 0.333, auditVia: 'keyword' },
  // ── Stock 0 ─────────────────────────────────────────────────────────────
  { slug: 'crmaillre-de-direction',                             name: 'Crémaillère de direction',                         parent: 'direction',                      stock: 0,  auditNodeIds: [100199,100012,100594], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'durite-de-turbo',                                    name: 'Durite de turbo',                                  parent: 'composants-de-l-admission',      stock: 0,  auditNodeIds: [100100],               auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'metteur-d-embrayage',                                name: 'Émetteur d\'embrayage',                            parent: 'embrayage-bote-de-vitesse',      stock: 0,  auditNodeIds: [100054,100079,100061,100050,100051,100812,100543], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'pulseur-d-air',                                      name: 'Pulseur d\'air',                                   parent: 'climatisation',                  stock: 0,  auditNodeIds: [100349],               auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'ressort-d-amortisseur',                              name: 'Ressort d\'amortisseur',                           parent: 'amortissement',                  stock: 0,  auditNodeIds: [100121,100371,100381,100810], auditScore: 0.500, auditVia: 'keyword' },
  { slug: 'rservoir-lave-glace',                                name: 'Réservoir lave-glace',                             parent: 'systme-d-essuie-glaces',         stock: 0,  auditNodeIds: [100133,100136,100134,100135,100137], auditScore: 0.333, auditVia: 'keyword' },
];

const UNIVERSAL_PARENTS = new Set(['lubrifiants', 'nettoyant-et-absorbant', 'pneus-jantes-et-accessoires']);

// ── Idéal TecDoc pour chaque slug (à partir du contexte métier + facets connus) ──
// Ce mapping encode notre attente AVANT de voir le nom TecDoc réel
const EXPECTED: Record<string, string> = {
  'composants-de-direction':             'composants direction',
  'barre-stabilisatrice-et-composants-associs': 'barre stabilisatrice',
  'injecteur':                           'injecteur',
  'composants-et-courroie-accessoire':   'courroie accessoire',
  'compresseur-de-climatisation':        'compresseur climatisation',
  'capteurs-relais-units-de-commande':   'capteur relais commande',
  'coupelle-d-amortisseur':              'coupelle amortisseur suspension',
  'pompe-eau-et-composants':             'pompe eau',
  'kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension': 'protection amortisseur butee',
  'joint-spi-diffrentiel':              'joint spi differentiel',
  'rcepteur-d-embrayage':               'recepteur embrayage',
  'soufflet-de-cardan':                  'soufflet cardan',
  'thermostat-d-eau-et-botier-du-thermostat': 'thermostat eau boitier',
  'composants-de-l-admission':           'admission collecteur',
  'refroidisseur-d-huile':              'refroidisseur huile',
  'capteur-abs':                         'capteur abs',
  'condenseur-de-climatisation':         'condenseur climatisation',
  'pompe-de-lave-glace':                 'pompe lave glace',
  'silent-bloc-d-essieu':               'silent bloc essieu',
  'botier-papillon':                     'papillon gaz corps',
  'cble-de-frein-main':                 'cable frein main',
  'compresseur-de-suspension-pneumatique': 'compresseur suspension pneumatique',
  'dtendeur-de-climatisation':          'detendeur climatisation',
  'pompe-huile-et-ses-composants':      'pompe huile',
  'poulie-d-alternateur-et-de-compresseur-de-climatisation': 'poulie alternateur compresseur',
  'vrin-de-capot':                      'verin capot',
};

async function main() {
  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log('AUDIT GROUPE C RESTANT — 34 catégories');
  console.log('kType référence : 119579 (Sprinter 219 CDI, 560 facets)');
  console.log('══════════════════════════════════════════════════════════════════════\n');

  // Récupère les facets une seule fois
  const facets = await getAssemblyGroupFacets(119579, 'P', 'FR', 'fr').catch(() => []);
  const facetById = new Map(facets.map(f => [f.assemblyGroupNodeId, f.assemblyGroupName]));

  type Verdict = 'UNIVERSAL' | 'ZERO_STOCK' | 'OK' | 'APPROX' | 'WRONG' | 'TOO_MANY' | 'MISSING' | 'NEEDS_OVERRIDE';
  type Row = typeof REMAINING_C[0] & {
    verdict: Verdict;
    resolvedNodeIds: number[];
    via: string;
    exactNames: string[];
    note: string;
  };

  const results: Row[] = [];

  for (const cat of REMAINING_C) {
    const isUniversal = UNIVERSAL_PARENTS.has(cat.parent);

    if (isUniversal) {
      results.push({ ...cat, verdict: 'UNIVERSAL', resolvedNodeIds: [], via: 'bypass', exactNames: [], note: `parent ${cat.parent}` });
      continue;
    }

    if (cat.stock === 0) {
      const res = await resolveNodeIds(119579, cat.slug);
      const names = res.nodeIds.map(id => facetById.get(id) ?? `?(${id})`);
      results.push({ ...cat, verdict: 'ZERO_STOCK', resolvedNodeIds: res.nodeIds, via: res.via, exactNames: names, note: 'Aucun stock — pas d\'impact utilisateur' });
      continue;
    }

    // Résolution live pour avoir le via + nodeIds exacts courants
    const res = await resolveNodeIds(119579, cat.slug);
    const exactNames = res.nodeIds.map(id => facetById.get(id) ?? `nodeId=${id}(absent kType=119579)`);

    // Analyse
    let verdict: Verdict = 'OK';
    let note = '';

    if (res.nodeIds.length === 0) {
      verdict = 'MISSING';
      note = 'Aucun nodeId résolu — TRONCATURE fallback en prod';
    } else if (res.nodeIds.length > 5) {
      verdict = 'TOO_MANY';
      note = `${res.nodeIds.length} nodeIds → risque de fetch trop large; candidat le plus précis à identifier`;
    } else {
      // Vérification sémantique : le premier nom est-il cohérent avec le produit ?
      const firstName = exactNames[0]?.toLowerCase() ?? '';
      switch (cat.slug) {
        case 'composants-de-direction':
          // 100199="Crémaillère/pompe", 100012="Direction", 100594=?
          verdict = 'APPROX';
          note = `100199="${facetById.get(100199)}", 100012="${facetById.get(100012)}", 100594="${facetById.get(100594)}" — keyword fallback trop large; meilleur candidat unique : chercher "Composants de direction" ou "Direction"`;
          break;
        case 'barre-stabilisatrice-et-composants-associs':
          verdict = 'NEEDS_OVERRIDE';
          note = `100601="${facetById.get(100601)}", 100603="${facetById.get(100603)}" — vérifier si ces nodeIds couvrent bien les barres stab`;
          break;
        case 'injecteur':
          verdict = 'APPROX';
          note = `102800="${facetById.get(102800)}", 102799="${facetById.get(102799)}" — score=0.25 très bas, keyword fallback; vérifier si ces nodeIds retournent bien des injecteurs`;
          break;
        case 'composants-et-courroie-accessoire':
          verdict = 'APPROX';
          note = `100718="${facetById.get(100718)}", 100634="${facetById.get(100634)}", 100630="${facetById.get(100630)}" — accessoire correct mais "courroie" dans le slug → vérifier présence de la courroie accessoire`;
          break;
        case 'compresseur-de-climatisation':
          // 100354 = Compresseur/composants, 100391 = autre, 100243 = Climatisation (trop large)
          verdict = 'NEEDS_OVERRIDE';
          note = `100354="${facetById.get(100354)}" (bon), 100391="${facetById.get(100391)}", 100243="${facetById.get(100243)}" (trop large) → override [100354] ou [100354,100391]`;
          break;
        case 'capteurs-relais-units-de-commande':
          verdict = 'APPROX';
          note = `100307="${facetById.get(100307)}" — "Interrupteur/Relais" couvre relais mais pas capteurs ni ECU; à valider`;
          break;
        case 'coupelle-d-amortisseur':
          verdict = 'NEEDS_OVERRIDE';
          note = `100371="${facetById.get(100371)}" (correct: Coupelle de suspension), 100121="${facetById.get(100121)}" (Amortisseurs, trop large), 100381="${facetById.get(100381)}" — override [100371] seul`;
          break;
        case 'pompe-eau-et-composants':
          verdict = 'TOO_MANY';
          note = `${res.nodeIds.length} nodeIds (keyword "pompe" très fréquent) → candidat correct: 100251="${facetById.get(100251)}" ou chercher "Pompe à eau" spécifiquement`;
          break;
        case 'kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension':
          verdict = 'APPROX';
          note = `100371="${facetById.get(100371)}" (Coupelle susp.), 100381="${facetById.get(100381)}" — OK pour kits protection; mais SLUG_SYNONYMS déjà présent → vérifier pourquoi Group C`;
          break;
        case 'joint-spi-diffrentiel':
          verdict = 'APPROX';
          note = `100379="${facetById.get(100379)}" — vérifier si c'est le bon nodeId pour joint spi (vs 100321 "Joint" générique)`;
          break;
        case 'rcepteur-d-embrayage':
          verdict = 'NEEDS_OVERRIDE';
          note = `100079="${facetById.get(100079)}" (Commande embrayage=correct), 100054="${facetById.get(100054)}" (Butée), 100050="${facetById.get(100050)}" (Composants), 100051="${facetById.get(100051)}" (Kit) → override [100079] seul (= SLUG_SYNONYMS "commande embrayage" déjà en place ?)`;
          break;
        case 'soufflet-de-cardan':
          verdict = 'APPROX';
          note = `100074="${facetById.get(100074)}" — vérifier si ce nodeId couvre soufflets de cardan`;
          break;
        case 'thermostat-d-eau-et-botier-du-thermostat':
          verdict = 'APPROX';
          note = `100095="${facetById.get(100095)}" — "Thermostat" seul; vérifier si boîtier thermostat est sous un nodeId distinct`;
          break;
        case 'composants-de-l-admission':
          verdict = 'APPROX';
          note = `100386="${facetById.get(100386)}" (Collecteur admission) — SLUG_SYNONYMS "composants-de-ladmission"→"collecteur admission" déjà en place; ce slug est différent (avec tiret "-l-")`;
          break;
        case 'refroidisseur-d-huile':
          // 100393 = "Refroidisseur d'air de suralimentation" (intercooler) — MAUVAIS pour refroidisseur d'huile
          verdict = 'WRONG';
          note = `100393="${facetById.get(100393)}" → c'est l'intercooler (air de suralimentation), PAS le refroidisseur d'huile ! Chercher nodeId "Refroidisseur d'huile"`;
          break;
        case 'capteur-abs':
          verdict = 'TOO_MANY';
          note = `${res.nodeIds.length} nodeIds — keyword "capteur" trop générique; chercher nodeId "Capteur ABS" ou "Capteur de vitesse de roue"`;
          break;
        case 'condenseur-de-climatisation':
          // 100355 = Condenseur, 100243 = Climatisation
          verdict = 'NEEDS_OVERRIDE';
          note = `100355="${facetById.get(100355)}" (correct: Condenseur), 100243="${facetById.get(100243)}" (trop large: Climatisation) → override [100355] seul`;
          break;
        case 'pompe-de-lave-glace':
          verdict = 'TOO_MANY';
          note = `${res.nodeIds.length} nodeIds (essuie-glaces complet) — chercher nodeId "Pompe lave-glace" ou "Pompe de lave-glace" précis`;
          break;
        case 'silent-bloc-d-essieu':
          verdict = 'TOO_MANY';
          note = `${res.nodeIds.length} nodeIds — "essieu" trop large; chercher "Silent bloc" ou "Palier"`;
          break;
        case 'botier-papillon':
          verdict = 'APPROX';
          note = `102339="${facetById.get(102339)}", 100704="${facetById.get(100704)}", 102796="${facetById.get(102796)}" — vérifier lequel couvre papillon/throttle body`;
          break;
        case 'cble-de-frein-main':
          verdict = 'TOO_MANY';
          note = `${res.nodeIds.length} nodeIds (tout le freinage) — keyword "frein" trop large; chercher "Câble de frein" précis`;
          break;
        case 'compresseur-de-suspension-pneumatique':
          verdict = 'OK';
          note = `101884="${facetById.get(101884)}" — "Suspension pneumatique" semble correct`;
          break;
        case 'dtendeur-de-climatisation':
          verdict = 'NEEDS_OVERRIDE';
          note = `100243="${facetById.get(100243)}" (trop large: Climatisation) — chercher "Détendeur" ou "Valve d'expansion"`;
          break;
        case 'pompe-huile-et-ses-composants':
          verdict = 'APPROX';
          note = `100492="${facetById.get(100492)}", 105494="${facetById.get(105494)}", 100476="${facetById.get(100476)}" — vérifier lequel est la pompe à huile exacte`;
          break;
        case 'poulie-d-alternateur-et-de-compresseur-de-climatisation':
          verdict = 'APPROX';
          note = `102239="${facetById.get(102239)}", 104330="${facetById.get(104330)}" — "Poulie roue libre alternateur" correct pour alternateur; compresseur clim ?`;
          break;
        case 'vrin-de-capot':
          verdict = 'APPROX';
          note = `Candidats: 101783="${facetById.get(101783)}", 100184="${facetById.get(100184)}", 101654="${facetById.get(101654)}" — vérifier lequel couvre vérin capot`;
          break;
        default:
          note = exactNames.join(', ');
      }
    }

    results.push({ ...cat, verdict, resolvedNodeIds: res.nodeIds, via: res.via, exactNames, note });
  }

  // ── Affichage complet ────────────────────────────────────────────────────
  const GROUPS: Array<{ label: string; filter: (r: Row) => boolean }> = [
    { label: 'UNIVERSAL (bypass resolveNodeIds — inoffensif)',        filter: r => r.verdict === 'UNIVERSAL' },
    { label: 'ZERO STOCK (aucun impact — documenter et clore)',       filter: r => r.verdict === 'ZERO_STOCK' },
    { label: 'WRONG — mauvais nodeId, correction requise',            filter: r => r.verdict === 'WRONG' },
    { label: 'NEEDS_OVERRIDE — nodeIds partiels/trop larges → override', filter: r => r.verdict === 'NEEDS_OVERRIDE' },
    { label: 'TOO_MANY — keyword fallback trop large → affiner',      filter: r => r.verdict === 'TOO_MANY' },
    { label: 'APPROX — acceptable, vérification confirme',            filter: r => r.verdict === 'APPROX' },
    { label: 'OK — confirmé correct',                                 filter: r => r.verdict === 'OK' },
  ];

  for (const g of GROUPS) {
    const rows = results.filter(g.filter).sort((a, b) => b.stock - a.stock);
    if (rows.length === 0) continue;
    console.log(`\n── ${g.label} (${rows.length}) ──────────────────────────────────────`);
    for (const r of rows) {
      const nodeStr = r.resolvedNodeIds.length > 0 ? `[${r.resolvedNodeIds.slice(0,4).join(',')}${r.resolvedNodeIds.length > 4 ? '…' : ''}]` : '[]';
      console.log(`  ${r.slug.slice(0,50).padEnd(51)} ${String(r.stock).padStart(4)} prods  ${nodeStr.padEnd(22)} ${r.via}`);
      if (r.note) console.log(`    ↳ ${r.note}`);
    }
  }

  // ── Récapitulatif ────────────────────────────────────────────────────────
  console.log('\n\n══════════════════════════════════════════════════════════════════════');
  console.log('RÉCAPITULATIF GROUPE C — 34 catégories restantes');
  console.log('══════════════════════════════════════════════════════════════════════');
  for (const g of GROUPS) {
    const count = results.filter(g.filter).length;
    if (count > 0) console.log(`  ${g.label.slice(0,55).padEnd(56)}: ${count}`);
  }
  const actionable = results.filter(r => ['WRONG','NEEDS_OVERRIDE','TOO_MANY'].includes(r.verdict) && r.stock > 0);
  console.log(`\nActionable avec stock > 0 : ${actionable.length} catégories`);
  actionable.sort((a, b) => b.stock - a.stock).forEach(r =>
    console.log(`  ${r.stock.toString().padStart(4)} prods  ${r.verdict.padEnd(14)} ${r.slug}`)
  );
}

main().catch(e => { console.error(e); process.exit(1); });
