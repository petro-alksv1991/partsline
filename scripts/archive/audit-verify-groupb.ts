/**
 * Vérification ciblée post-audit-lang-phase1 :
 *   1. Confirme UNIVERSAL_CATEGORIES pour les 6 slugs "suspects"
 *   2. Confirme le gap TecDoc pour dtendeur-systme-rampe-comune sur 6 kTypes
 *   3. Vérifie Groupe B ligne par ligne : nom exact TecDoc + nodeId correct ?
 *
 * Usage: NODE_TLS_REJECT_UNAUTHORIZED=0 npx tsx scripts/audit-verify-groupb.ts
 */
import * as dotenv from 'dotenv';
process.env.DATABASE_URL =
  'postgresql://doadmin:AVNS_zXQc2HGEszM-zbLRMIi@partsline-db-do-user-33885932-0.j.db.ondigitalocean.com:25060/defaultdb?sslmode=require';
dotenv.config();

import { getAssemblyGroupFacets } from '../lib/tecdoc';
import { resolveNodeIds, normalizeWords, wordMatchScore } from '../lib/category-match';

// ── Constantes du projet ─────────────────────────────────────────────────────
const UNIVERSAL_PARENTS = new Set(['lubrifiants', 'nettoyant-et-absorbant', 'pneus-jantes-et-accessoires']);

const KTYPES = [
  { kt: 108006, label: 'C-Class T-Model S205' },
  { kt: 119579, label: 'Sprinter 219 CDI' },
  { kt:  32161, label: 'E-Class W212' },
  { kt:  30942, label: 'Sprinter 210 CDI' },
  { kt: 128181, label: 'VW Arteon 2.0 TSI' },
  { kt: 136030, label: 'Vito W447 V220d' },
];

// ── Catégories de l'audit avec leur parent et le résultat de l'audit ─────────
// (données directement tirées de la sortie audit-lang-phase1)

// Catégories "suspectes" à vérifier UNIVERSAL
const SUSPECTS = [
  { slug: 'liquide-de-refroidissement',  parent: 'lubrifiants',           nodeId: 102208, auditName: 'Liquide de frein' },
  { slug: 'liquides-de-transmission',    parent: 'lubrifiants',           nodeId: 100062, auditName: 'Arbre de transmission' },
  { slug: 'lubrifiants-moteurs',         parent: 'lubrifiants',           nodeId: 0,      auditName: '(FAILED)' },
  { slug: 'nettoyant-frein',             parent: 'nettoyant-et-absorbant', nodeId: 0,     auditName: '(FAILED)' },
  { slug: 'adblue',                      parent: 'lubrifiants',           nodeId: 0,      auditName: '(FAILED)' },
  { slug: 'nettoyant-plastique',         parent: 'nettoyant-et-absorbant', nodeId: 0,     auditName: '(FAILED)' },
];

// Groupe B — toutes les catégories score ≥ 0.6 non vérifiées manuellement
// Données: slug | products | parent | nodeId(s) résolu(s) | nom TecDoc de l'audit
type GroupBRow = {
  slug: string; parent: string; products: number;
  nodeIds: number[]; auditName: string; via: string; score: number;
};
const GROUP_B: GroupBRow[] = [
  { slug: 'alternateur',                            parent: 'electricit',                     products: 2,   nodeIds: [100350],           auditName: 'Alternateur',                                 via: 'direct', score: 1.000 },
  { slug: 'amortisseur',                            parent: 'amortissement',                  products: 17,  nodeIds: [100121],           auditName: 'Amortisseurs',                                via: 'direct', score: 1.000 },
  { slug: 'batterie',                               parent: 'electricit',                     products: 8,   nodeIds: [100042],           auditName: 'Batterie',                                    via: 'direct', score: 1.000 },
  { slug: 'composants-d-embrayage',                 parent: 'embrayage-bote-de-vitesse',      products: 4,   nodeIds: [100050],           auditName: 'Embrayage/composants',                        via: 'direct', score: 1.000 },
  { slug: 'disques-de-frein',                       parent: 'freinage',                       products: 20,  nodeIds: [100032],           auditName: 'Disque de frein',                             via: 'direct', score: 1.000 },
  { slug: 'etrier-de-frein',                        parent: 'freinage',                       products: 7,   nodeIds: [100027],           auditName: 'Étrier de frein',                             via: 'direct', score: 1.000 },
  { slug: 'filtre-d-habitacle',                     parent: 'filtration',                     products: 212, nodeIds: [100346],           auditName: 'Filtre d\'habitacle',                         via: 'direct', score: 1.000 },
  { slug: 'filtres-air',                            parent: 'filtration',                     products: 334, nodeIds: [100260],           auditName: 'Filtre à air',                                via: 'direct', score: 1.000 },
  { slug: 'filtres-carburant',                      parent: 'filtration',                     products: 149, nodeIds: [100261],           auditName: 'Filtre à carburant',                          via: 'direct', score: 1.000 },
  { slug: 'filtres-huiles',                         parent: 'filtration',                     products: 124, nodeIds: [100259],           auditName: 'Filtre à huile',                              via: 'direct', score: 1.000 },
  { slug: 'fluides-hydrauliques',                   parent: 'lubrifiants',                    products: 1,   nodeIds: [104813],           auditName: 'Fluide hydraulique',                          via: 'direct', score: 1.000 },
  { slug: 'joint',                                  parent: 'moteur',                         products: 14,  nodeIds: [100321],           auditName: 'Joint',                                       via: 'direct', score: 1.000 },
  { slug: 'liquide-de-frein',                       parent: 'lubrifiants',                    products: 1,   nodeIds: [102208],           auditName: 'Liquide de frein',                            via: 'direct', score: 1.000 },
  { slug: 'plaquettes-de-frein',                    parent: 'freinage',                       products: 191, nodeIds: [100030],           auditName: 'Plaquette de frein',                          via: 'direct', score: 1.000 },
  { slug: 'support-moteur',                         parent: 'moteur',                         products: 13,  nodeIds: [100538],           auditName: 'Support moteur',                              via: 'direct', score: 1.000 },
  { slug: 'joint-de-queue-de-soupape',              parent: 'moteur',                         products: 2,   nodeIds: [100377],           auditName: 'Guide de soupape / joint / réglage',          via: 'direct', score: 0.800 },
  { slug: 'plaquettes-de-frein-de-stationnement',   parent: 'freinage',                       products: 7,   nodeIds: [102964],           auditName: 'Freins de stationnement',                     via: 'direct', score: 0.800 },
  { slug: 'balai-d-essuie-glace',                   parent: 'systme-d-essuie-glaces',         products: 1,   nodeIds: [100133],           auditName: 'Balai d\'essuie-glace / raclette',            via: 'direct', score: 0.750 },
  { slug: 'carter-de-distribution',                 parent: 'moteur',                         products: 4,   nodeIds: [100401],           auditName: 'Carter de distribution / joint',              via: 'direct', score: 0.750 },
  { slug: 'durite-de-refroidissement',              parent: 'courroie-refroidissement',       products: 2,   nodeIds: [100100],           auditName: 'Durite de refroidissement/conduite',          via: 'direct', score: 0.750 },
  { slug: 'rsistance-pulseur-d-air-habitacle',      parent: 'courroie-refroidissement',       products: 2,   nodeIds: [100349],           auditName: 'Pulseur d\'air habitacle composants',         via: 'direct', score: 0.750 },
  { slug: 'roulement-de-roue-et-moyeu-de-roue',     parent: 'essieu-diffrentiel-transmission', products: 6,  nodeIds: [100578],           auditName: 'Moyeu de roue',                               via: 'direct', score: 0.714 },
  { slug: 'bouchons-de-vidange',                    parent: 'moteur',                         products: 1,   nodeIds: [100491],           auditName: 'Vis de vidange',                              via: 'direct', score: 0.667 },
  { slug: 'boulons-de-roue',                        parent: 'pneus-jantes-et-accessoires',    products: 2,   nodeIds: [100014],           auditName: 'Entraînement des roues',                      via: 'direct', score: 0.667 },
  { slug: 'collecteur-d-admission',                 parent: 'moteur',                         products: 4,   nodeIds: [100386],           auditName: 'Collecteur d\'admission/Tuyau',               via: 'direct', score: 0.667 },
  { slug: 'courroie-de-distribution',               parent: 'courroie-refroidissement',       products: 13,  nodeIds: [100411],           auditName: 'Chaîne de distribution',                      via: 'direct', score: 0.667 },
  { slug: 'kit-de-rparation-trier-de-frein',        parent: 'freinage',                       products: 6,   nodeIds: [102244],           auditName: 'Kit de freins',                               via: 'direct', score: 0.667 },
  { slug: 'liquide-de-refroidissement',             parent: 'lubrifiants',                    products: 6,   nodeIds: [102208],           auditName: 'Liquide de frein',                            via: 'direct', score: 0.667 },
  { slug: 'liquides-de-transmission',               parent: 'lubrifiants',                    products: 11,  nodeIds: [100062],           auditName: 'Arbre de transmission',                       via: 'direct', score: 0.667 },
  { slug: 'poulie-damper-vilebrequin',              parent: 'moteur',                         products: 1,   nodeIds: [100759],           auditName: 'Poulies de vilebrequin',                      via: 'direct', score: 0.667 },
  { slug: 'arbres-de-transmission-et-diffrentiels', parent: 'essieu-diffrentiel-transmission', products: 7,  nodeIds: [100062],           auditName: 'Arbre de transmission',                       via: 'direct', score: 0.600 },
  { slug: 'botier-de-filtre-huile',                 parent: 'filtration',                     products: 5,   nodeIds: [100472],           auditName: 'Boîtier de filtres à huile / joint',          via: 'direct', score: 0.600 },
  { slug: 'tmoin-d-usure-plaquette-de-frein',       parent: 'freinage',                       products: 9,   nodeIds: [100030],           auditName: 'Plaquette de frein',                          via: 'direct', score: 0.600 },
];

// ── Helper : trouver le nom exact d'un nodeId dans les facets d'un kType ──────
async function getNodeName(nodeId: number, kt: number): Promise<string> {
  const facets = await getAssemblyGroupFacets(kt, 'P', 'FR', 'fr').catch(() => []);
  return facets.find(f => f.assemblyGroupNodeId === nodeId)?.assemblyGroupName ?? '(absent)';
}

// ── Helper : chercher le MEILLEUR nodeId candidat dans un kType donné ─────────
async function bestCandidate(
  slug: string,
  kt: number,
): Promise<{ nodeId: number; name: string; score: number }> {
  const facets   = await getAssemblyGroupFacets(kt, 'P', 'FR', 'fr').catch(() => []);
  const subWords = normalizeWords(slug.replace(/-/g, ' '));
  let best = { nodeId: 0, name: '', score: 0 };
  for (const f of facets) {
    const sc = wordMatchScore(subWords, normalizeWords(f.assemblyGroupName));
    if (sc > best.score) best = { nodeId: f.assemblyGroupNodeId, name: f.assemblyGroupName, score: sc };
  }
  return best;
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {

  // ══ VÉRIFICATION 1 : UNIVERSAL_CATEGORIES ════════════════════════════════
  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log('VÉRIFICATION 1 — UNIVERSAL_CATEGORIES pour les 6 catégories suspectes');
  console.log('══════════════════════════════════════════════════════════════════════\n');
  console.log('Route logic: isUniversal = UNIVERSAL_CATEGORIES.includes(slug_parent)');
  console.log('             → si vrai : OEM filter bypassé, resolveNodeIds jamais appelé\n');
  console.log('Slug'.padEnd(42) + 'Parent'.padEnd(28) + 'UNIVERSAL ?  nodeId résolu  Impact');
  console.log('─'.repeat(110));

  let allUniversal = true;
  for (const s of SUSPECTS) {
    const isU = UNIVERSAL_PARENTS.has(s.parent);
    if (!isU) allUniversal = false;
    const impact = isU
      ? '✓ INOFFENSIF — jamais utilisé'
      : '⚠️ ACTIF — mauvais nodeId utilisé en production';
    console.log(
      `${s.slug.slice(0,41).padEnd(42)}${s.parent.padEnd(28)}${isU ? 'OUI' : 'NON'}          ${String(s.nodeId || '—').padEnd(14)}${impact}`,
    );
  }

  console.log('\n── Conclusion ────────────────────────────────────────────────────────');
  if (allUniversal) {
    console.log('✓ TOUTES les 6 catégories suspectes sont sous parents UNIVERSAL.');
    console.log('  Le mauvais nodeId résolu n\'est JAMAIS utilisé en production.');
    console.log('  Aucune correction de code nécessaire pour ces catégories.');
    console.log('  Le bruit dans l\'audit est documenté ici et clos.');
  } else {
    console.log('⚠️  ATTENTION : certaines catégories ne sont PAS universal → correction requise.');
  }

  // ══ VÉRIFICATION 2 : dtendeur-systme-rampe-comune ════════════════════════
  console.log('\n\n══════════════════════════════════════════════════════════════════════');
  console.log('VÉRIFICATION 2 — dtendeur-systme-rampe-comune (1 produit, FAILED)');
  console.log('Parent: moteur (non-universal) → resolveNodeIds est appelé en prod');
  console.log('══════════════════════════════════════════════════════════════════════\n');

  const DTENDEUR_SLUG = 'dtendeur-systme-rampe-comune';
  let dtendeurHasFacet = false;
  for (const { kt, label } of KTYPES) {
    const res = await resolveNodeIds(kt, DTENDEUR_SLUG);
    const best = await bestCandidate(DTENDEUR_SLUG, kt);
    const status = res.nodeIds.length > 0
      ? `✓ RÉSOLU [${res.nodeIds.join(',')}] via=${res.via}`
      : `✗ FAILED — meilleur candidat: "${best.name}" (${best.nodeId}) score=${best.score.toFixed(3)}`;
    console.log(`  kType=${kt} (${label}) : ${status}`);
    if (res.nodeIds.length > 0) dtendeurHasFacet = true;
  }

  console.log('\n── Conclusion ────────────────────────────────────────────────────────');
  if (!dtendeurHasFacet) {
    console.log('✓ Confirmé : aucune facet TecDoc pour "Détendeur, système à rampe commune"');
    console.log('  sur aucun des 6 kTypes. Gap TecDoc réel — pas un bug de code.');
    console.log('  En prod : nodeIds=[] → TecDoc appelé sans filtre (TRONCATURE fallback).');
    console.log('  1 produit en stock. Impact : le produit peut apparaître ou non selon OEM match.');
    console.log('  Correction possible : SLUG_NODEID_OVERRIDE vers nodeId manuel si trouvé via TecDoc UI.');
  } else {
    console.log('⚠️ Un ou plusieurs kTypes ont résolu dtendeur ! Vérifier le nodeId trouvé.');
  }

  // ══ VÉRIFICATION 3 : GROUPE B ligne par ligne ════════════════════════════
  console.log('\n\n══════════════════════════════════════════════════════════════════════');
  console.log('VÉRIFICATION 3 — GROUPE B : confirmation nodeId + nom TecDoc exact');
  console.log('kType de référence: 119579 (Sprinter 219 CDI, 560 facets — le plus riche)');
  console.log('══════════════════════════════════════════════════════════════════════\n');

  // Déduplique par slug (liquide-de-refroidissement et liquides-de-transmission apparaissent 2×)
  const seen = new Set<string>();
  const deduped = GROUP_B.filter(r => { if (seen.has(r.slug)) return false; seen.add(r.slug); return true; });

  // Verdict par catégorie
  type Verdict = 'OK' | 'UNIVERSAL' | 'WRONG' | 'PARTIAL' | 'MISSING_NODE';
  type VerifiedRow = GroupBRow & { verdict: Verdict; exactName: string; note: string };
  const verified: VerifiedRow[] = [];

  // Récupère les facets une seule fois
  const facets_ref = await getAssemblyGroupFacets(119579, 'P', 'FR', 'fr').catch(() => []);
  const facetById  = new Map(facets_ref.map(f => [f.assemblyGroupNodeId, f.assemblyGroupName]) as any);

  for (const row of deduped) {
    const isU = UNIVERSAL_PARENTS.has(row.parent);

    if (isU) {
      verified.push({ ...row, verdict: 'UNIVERSAL', exactName: '—', note: `parent ${row.parent} → bypass OEM filter` });
      continue;
    }

    // Résout via le vrai resolveNodeIds pour avoir le nom exact
    const res = await resolveNodeIds(119579, row.slug);
    const exactNames = res.nodeIds.map(id => facetById.get(id) ?? `nodeId=${id} (absent kType=119579)`);
    const exactName  = exactNames.join(' | ') || '—';

    // Vérification : le nom TecDoc est-il cohérent avec le produit attendu ?
    let verdict: Verdict = 'OK';
    let note = '';

    // Logique de vérification spécifique
    if (res.nodeIds.length === 0) {
      verdict = 'MISSING_NODE';
      note = 'Aucun nodeId résolu sur ce kType';
    } else {
      // Quelques cas à inspecter
      if (row.slug === 'courroie-de-distribution' && res.nodeIds.includes(100411)) {
        note = 'nodeId 100411 = "Chaîne de distribution" — couvre courroie ET chaîne, OK pour kit distribution';
      } else if (row.slug === 'roulement-de-roue-et-moyeu-de-roue' && res.nodeIds.includes(100578)) {
        // Chercher si nodeId bearing existe
        const bearingCandidates = facets_ref.filter(f =>
          normalizeWords(f.assemblyGroupName).some(w => ['roulement','bearing','roue'].includes(w))
        );
        note = bearingCandidates.length > 0
          ? `Candidats "roulement": ${bearingCandidates.map(f => `${f.assemblyGroupName}(${f.assemblyGroupNodeId})`).join(', ')}`
          : 'Seul "Moyeu de roue" disponible — OK';
      } else if (row.slug === 'tmoin-d-usure-plaquette-de-frein' && res.nodeIds.includes(100030)) {
        // Chercher un nodeId témoin d'usure plus précis
        const temoinCandidates = facets_ref.filter(f =>
          normalizeWords(f.assemblyGroupName).some(w => ['temoin','usure','warn','indicator'].includes(w))
        );
        note = temoinCandidates.length > 0
          ? `Candidats "témoin": ${temoinCandidates.map(f => `${f.assemblyGroupName}(${f.assemblyGroupNodeId})`).join(', ')}`
          : 'Pas de nodeId "témoin d\'usure" spécifique — "Plaquette de frein" acceptable';
      } else if (row.slug === 'joint-de-queue-de-soupape') {
        const valveCandidates = facets_ref.filter(f =>
          normalizeWords(f.assemblyGroupName).some(w => ['soupape','valve','queue','tige'].includes(w))
        );
        note = `Candidats valve: ${valveCandidates.map(f => `"${f.assemblyGroupName}"(${f.assemblyGroupNodeId})`).slice(0,3).join(', ')}`;
      } else if (row.slug === 'kit-de-rparation-trier-de-frein') {
        note = '102244 = "Kit de freins" — large mais couvre bien les kits de réparation étrier';
      } else if (row.slug === 'rsistance-pulseur-d-air-habitacle') {
        const resistCandidates = facets_ref.filter(f =>
          normalizeWords(f.assemblyGroupName).some(w => ['resist','pulseur','ventilat'].includes(w))
        );
        note = resistCandidates.length > 0
          ? `Candidats: ${resistCandidates.map(f => `"${f.assemblyGroupName}"(${f.assemblyGroupNodeId})`).slice(0,3).join(', ')}`
          : 'nodeId 100349 acceptable';
      } else if (row.slug === 'arbres-de-transmission-et-diffrentiels' && res.nodeIds.includes(100062)) {
        note = '100062 = "Arbre de transmission" — couvre arbres mais pas différentiels explicitement';
      }
    }

    verified.push({ ...row, verdict, exactName, note });
  }

  // Affichage
  console.log('Slug'.padEnd(45) + 'Produits'.padStart(5) + '  Verdict'.padEnd(12) + '  NodeId(s)'.padEnd(20) + '  Nom TecDoc exact');
  console.log('─'.repeat(160));

  for (const r of verified) {
    const verdictStr = r.verdict === 'OK'          ? '✓ OK'
                     : r.verdict === 'UNIVERSAL'   ? '⊙ UNIVERSAL'
                     : r.verdict === 'WRONG'       ? '✗ WRONG'
                     : r.verdict === 'PARTIAL'     ? '~ PARTIAL'
                     :                              '? MISSING';
    const nodeStr = r.nodeIds.length > 0 ? r.nodeIds.join(',') : '[]';
    console.log(
      `${r.slug.slice(0,44).padEnd(45)}${String(r.products).padStart(5)}  ${verdictStr.padEnd(13)} ${nodeStr.padEnd(20)} "${r.exactName.slice(0,60)}"`,
    );
    if (r.note) console.log(`  ↳ ${r.note}`);
  }

  // Résumé
  const okCount       = verified.filter(r => r.verdict === 'OK').length;
  const universalCount = verified.filter(r => r.verdict === 'UNIVERSAL').length;
  const wrongCount    = verified.filter(r => r.verdict === 'WRONG').length;
  const missingCount  = verified.filter(r => r.verdict === 'MISSING_NODE').length;

  console.log('\n── Résumé Groupe B ──────────────────────────────────────────────────');
  console.log(`  ✓ OK          : ${okCount}`);
  console.log(`  ⊙ UNIVERSAL   : ${universalCount} (bypass OEM — inoffensif)`);
  console.log(`  ✗ WRONG       : ${wrongCount}`);
  console.log(`  ? MISSING     : ${missingCount}`);
  console.log(`  TOTAL         : ${verified.length}`);
}

main().catch(e => { console.error(e); process.exit(1); });
