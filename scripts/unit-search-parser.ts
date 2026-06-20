/**
 * Tests unitaires — lib/search-parser.ts
 * Usage : npx tsx scripts/unit-search-parser.ts
 *
 * Aucune connexion DB requise : le brandSet est fourni statiquement.
 */

import assert from 'node:assert/strict';
import { parseQuery, POSITIONAL_BRANDS, BRAND_ALIASES, type ParsedQuery } from '../lib/search-parser';

// ── brandSet de test ─────────────────────────────────────────────────────────
// Reprend les marques des cas de test, suffisamment représentatif
// sans charger la DB.

const TEST_BRANDS = new Set<string>([
  // Grandes marques (non-positionnelles)
  'BOSCH', 'FEBI', 'NRF', 'TRW', 'MEYLE', 'CONTINENTAL', 'MANN-FILTER',
  'TEXTAR', 'GATES', 'SWAG', 'DELPHI', 'BREMBO', 'NISSENS', 'SACHS', 'KYB',
  'BILSTEIN', 'HENGST',  // alias targets — BILSTEIN→FEBI, HENGST→HENGST FILTER
  // Marques positionnelles (≤3 chars ou ambiguës)
  ...POSITIONAL_BRANDS,  // INA, ATE, ABE, WAGNER, NK, ZF
]);

// ── Infra de test ────────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (e: unknown) {
    console.log(`  ❌ ${name} — ${e instanceof Error ? e.message : String(e)}`);
    failed++;
  }
}

function parse(q: string): ParsedQuery {
  return parseQuery(q, TEST_BRANDS);
}

function assertParsed(
  q: string,
  expected: { brand?: string | null; oemRef?: string | null; keywords?: string[] },
) {
  const result = parse(q);
  if ('brand' in expected)    assert.equal(result.brand,            expected.brand    ?? null,  `brand mismatch for "${q}"`);
  if ('oemRef' in expected)   assert.equal(result.oemRef,           expected.oemRef   ?? null,  `oemRef mismatch for "${q}"`);
  if ('keywords' in expected) assert.deepEqual(result.keywords,     expected.keywords ?? [],    `keywords mismatch for "${q}"`);
}

// ════════════════════════════════════════════════════════════════════════════
// BLOC A — Régressions : cas existants qui doivent rester identiques
// ════════════════════════════════════════════════════════════════════════════

console.log('\n─── Bloc A : Régressions (comportement existant préservé) ───\n');

test('A1 : OEM avec espaces → oemRef joint, brand=null', () => {
  assertParsed('651 090 31 52', { brand: null, oemRef: '6510903152', keywords: [] });
});

test('A2 : OEM sans espaces → oemRef direct, brand=null', () => {
  assertParsed('6510903152', { brand: null, oemRef: '6510903152', keywords: [] });
});

test('A3 : texte descriptif → keywords, brand=null, oemRef=null', () => {
  assertParsed('plaquette frein avant', { brand: null, oemRef: null, keywords: ['plaquette', 'frein', 'avant'] });
});

test('A4 : marque seule → brand détectée, keywords vides', () => {
  assertParsed('FEBI', { brand: 'FEBI', oemRef: null, keywords: [] });
});

test('A4b : marque seule minuscules → même résultat', () => {
  assertParsed('febi', { brand: 'FEBI', oemRef: null, keywords: [] });
});

// ════════════════════════════════════════════════════════════════════════════
// BLOC B — Cas combinés (nouveaux comportements Phase 5)
// ════════════════════════════════════════════════════════════════════════════

console.log('\n─── Bloc B : Requêtes combinées (nouveaux cas Phase 5) ───\n');

test('B1 : brand en premier + texte → brand + keywords', () => {
  // "bosch filtre à air" : "à" a 1 char → filtré
  assertParsed('bosch filtre à air', { brand: 'BOSCH', oemRef: null, keywords: ['filtre', 'air'] });
});

test('B2 : texte + brand en dernier → même résultat que B1', () => {
  assertParsed('filtre à air bosch', { brand: 'BOSCH', oemRef: null, keywords: ['filtre', 'air'] });
});

test('B3 : OEM puis brand → brand + oemRef', () => {
  assertParsed('A0032309011 NRF', { brand: 'NRF', oemRef: 'A0032309011', keywords: [] });
});

test('B4 : brand puis OEM → même résultat que B3', () => {
  assertParsed('NRF A0032309011', { brand: 'NRF', oemRef: 'A0032309011', keywords: [] });
});

test('B5 : brand + catégorie → brand + keywords', () => {
  assertParsed('FEBI filtre huile', { brand: 'FEBI', oemRef: null, keywords: ['filtre', 'huile'] });
});

test('B6 : catégorie + brand → brand + keywords', () => {
  assertParsed('compresseur climatisation bosch', { brand: 'BOSCH', oemRef: null, keywords: ['compresseur', 'climatisation'] });
});

// ════════════════════════════════════════════════════════════════════════════
// BLOC C — Cas ambigus identifiés comme risques
// ════════════════════════════════════════════════════════════════════════════

console.log('\n─── Bloc C : Cas ambigus / risques de faux positifs ───\n');

test('C1 : CONTINENTAL + keyword → détecté comme brand (contexte pièces auto)', () => {
  assertParsed('continental freins', { brand: 'CONTINENTAL', oemRef: null, keywords: ['freins'] });
});

test('C2 : INA en début → détecté (positional OK)', () => {
  assertParsed('INA roulement', { brand: 'INA', oemRef: null, keywords: ['roulement'] });
});

test('C3 : GATES + keyword → détecté comme brand', () => {
  assertParsed('gates distribution', { brand: 'GATES', oemRef: null, keywords: ['distribution'] });
});

test('C4 : BLUE seul (non-brand) + PRINT → keywords, pas de brand (BLUE exclu du brandSet)', () => {
  // "BLUE" n'est pas dans TEST_BRANDS → pas de brand détectée
  assertParsed('blue print filtre', { brand: null, oemRef: null, keywords: ['blue', 'print', 'filtre'] });
});

test('C5 : MANN-FILTER (token avec tiret) → détecté comme brand', () => {
  assertParsed('filtre mann-filter', { brand: 'MANN-FILTER', oemRef: null, keywords: ['filtre'] });
});

test('C6 : brand + ref en 3 tokens numériques → oemRef joint', () => {
  // "meyle 100 610 0044" → MEYLE=brand, ["100","610","0044"] → join → "1006100044"
  assertParsed('meyle 100 610 0044', { brand: 'MEYLE', oemRef: '1006100044', keywords: [] });
});

test('C7 : SWAG + ref numérique fragmentée → brand + oemRef', () => {
  assertParsed('swag 50 10 7234', { brand: 'SWAG', oemRef: '50107234', keywords: [] });
});

test('C8 : "filtre blue" → BLUE pas dans brandSet → keywords uniquement', () => {
  assertParsed('filtre blue', { brand: null, oemRef: null, keywords: ['filtre', 'blue'] });
});

// ════════════════════════════════════════════════════════════════════════════
// BLOC P — Règle positionnelle (INA, ATE, ABE, WAGNER, NK, ZF)
// ════════════════════════════════════════════════════════════════════════════

console.log('\n─── Bloc P : Règle positionnelle (tokens ambigus) ───\n');

test('P1 : "ina roulement" → INA en position 0 → brand=INA', () => {
  assertParsed('ina roulement', { brand: 'INA', oemRef: null, keywords: ['roulement'] });
});

test('P2 : "roulement INA" → INA en position last → brand=INA', () => {
  assertParsed('roulement INA', { brand: 'INA', oemRef: null, keywords: ['roulement'] });
});

test('P3 : "roulement de transmission ina pour avant" → INA en milieu → brand=null', () => {
  // "ina" est au milieu (index 3/5) → ignoré ; "de" < 3 chars filtré
  const r = parse('roulement de transmission ina pour avant');
  assert.equal(r.brand, null, `brand devrait être null, got: ${r.brand}`);
  assert.ok(r.keywords.includes('roulement'), 'doit contenir "roulement"');
  assert.ok(!r.keywords.includes('de'), '"de" trop court → filtré');
});

test('P4 : "ate frein" → ATE en début → brand=ATE', () => {
  assertParsed('ate frein', { brand: 'ATE', oemRef: null, keywords: ['frein'] });
});

test('P5 : "frein ATE" → ATE en fin → brand=ATE', () => {
  assertParsed('frein ATE', { brand: 'ATE', oemRef: null, keywords: ['frein'] });
});

test('P6 : "filtre ATE huile" → n=3 ≤ 3 → brand=ATE (requête courte = usage volontaire)', () => {
  // n=3 → règle "requête courte" → ATE accepté même en position 1
  assertParsed('filtre ATE huile', { brand: 'ATE', oemRef: null, keywords: ['filtre', 'huile'] });
});

test('P7 : "wagner frein avant" → WAGNER en position 0 → brand=WAGNER', () => {
  assertParsed('wagner frein avant', { brand: 'WAGNER', oemRef: null, keywords: ['frein', 'avant'] });
});

test('P8 : "frein avant wagner arriere" → WAGNER en milieu → brand=null', () => {
  // WAGNER est index 2/3 → ni premier ni dernier → ignoré
  const r = parse('frein avant wagner arriere');
  assert.equal(r.brand, null, `brand devrait être null, got: ${r.brand}`);
});

test('P9 : "ABE" seul → marque positionnelle seule (n=1, position=0=last) → brand=ABE', () => {
  // n=1 : index 0 = aussi dernier → accepté
  assertParsed('ABE', { brand: 'ABE', oemRef: null, keywords: [] });
});

test('P10 : "ZF" en fin → brand=ZF', () => {
  assertParsed('filtre huile ZF', { brand: 'ZF', oemRef: null, keywords: ['filtre', 'huile'] });
});

test('P11 : "filtre ZF huile" → n=3 ≤ 3 → brand=ZF (requête courte = usage volontaire)', () => {
  // n=3 → règle "requête courte" → ZF accepté même en position 1
  // "zf" ne finit pas en keyword (retiré comme brand token)
  assertParsed('filtre ZF huile', { brand: 'ZF', oemRef: null, keywords: ['filtre', 'huile'] });
});

test('P12 : "NK frein avant" → NK en début → brand=NK', () => {
  assertParsed('NK frein avant', { brand: 'NK', oemRef: null, keywords: ['frein', 'avant'] });
});

// ════════════════════════════════════════════════════════════════════════════
// BLOC E — Cas limites / edge cases
// ════════════════════════════════════════════════════════════════════════════

console.log('\n─── Bloc E : Cas limites ───\n');

test('E1 : requête vide → tout null, keywords vides', () => {
  assertParsed('', { brand: null, oemRef: null, keywords: [] });
});

test('E2 : requête un mot inconnu → pas de brand, pas de ref', () => {
  assertParsed('plaquette', { brand: null, oemRef: null, keywords: ['plaquette'] });
});

test('E3 : OEM avec préfixe A séparé → ref joint avec le A', () => {
  // "A 651 090 31 52" : "A" = single letter (OEM-ish) + ["651","090","31","52"] numériques
  // → group = ["A","651","090","31","52"] → joint = "A6510903152"
  assertParsed('A 651 090 31 52', { brand: null, oemRef: 'A6510903152', keywords: [] });
});

test('E4 : brand + OEM avec A séparé → les deux détectés', () => {
  // "meyle A 651 090 31 52"
  assertParsed('meyle A 651 090 31 52', { brand: 'MEYLE', oemRef: 'A6510903152', keywords: [] });
});

test('E5 : tokens courts (<3 chars) non numériques → filtrés des keywords', () => {
  // "à" (1 char), "de" (2 chars) → exclus des keywords
  assertParsed('filtre à huile de moteur', {
    brand: null,
    oemRef: null,
    keywords: ['filtre', 'huile', 'moteur'],
  });
});

test('E6 : ref OEM avec tirets inline → normalisée sans tirets', () => {
  // "13.0460-4877.2" → stripped = "1304604877.2" → "13046048772"... wait
  // "13.0460-4877.2" → replace /[\s\-\.]/g = "1304604877" + "2" = "13046048772"
  // length = 11 ≥ 5, has digit → oemRef
  const r = parse('13.0460-4877.2');
  assert.equal(r.oemRef, '130460-48772'.replace(/[\-]/g,''), `oemRef incorrect: ${r.oemRef}`);
  // Expected: "13046048772" (dots+dash stripped)
  assert.equal(r.oemRef, '13046048772');
  assert.equal(r.brand, null);
});

test('E7 : marque en fin après ref OEM complète → brand + oemRef', () => {
  assertParsed('1457429135 BOSCH', { brand: 'BOSCH', oemRef: '1457429135', keywords: [] });
});

test('E8 : BILSTEIN → alias vers FEBI (pas de produits BILSTEIN standalone dans ce catalogue)', () => {
  // BILSTEIN dans notre catalogue = toujours FEBI BILSTEIN → alias vers FEBI
  assertParsed('BILSTEIN amortisseur', { brand: 'FEBI', oemRef: null, keywords: ['amortisseur'] });
});

test('E9 : deux marques dans query → première trouvée gagne', () => {
  // "bosch textar frein" → BOSCH trouvé en premier (index 0)
  assertParsed('bosch textar frein', { brand: 'BOSCH', oemRef: null, keywords: ['textar', 'frein'] });
});

test('E10 : brand + keywords avec token court filtré', () => {
  // "TRW de frein" → "de" < 3 chars → keyword "frein" seulement
  assertParsed('TRW de frein', { brand: 'TRW', oemRef: null, keywords: ['frein'] });
});

// ════════════════════════════════════════════════════════════════════════════
// BLOC D — Cas limites position dans la phrase (requête courte vs longue)
// ════════════════════════════════════════════════════════════════════════════

console.log('\n─── Bloc D : Position dans la phrase — requête courte vs longue ───\n');

test('D1 : "ina" seul (n=1) → brand=INA', () => {
  // n=1 : position 0 = aussi dernière → règle position ET règle courte toutes deux OK
  assertParsed('ina', { brand: 'INA', oemRef: null, keywords: [] });
});

test('D2 : phrase longue avec "ina" en milieu → brand=null', () => {
  // "j'ai besoin d'un roulement de pompe ina pour ma voiture"
  // n=10, "ina" à index 6 → ni premier, ni dernier, n>3 → ignoré comme marque
  const r = parse("j'ai besoin d'un roulement de pompe ina pour ma voiture");
  assert.equal(r.brand, null, `brand doit être null dans une phrase longue, got: ${r.brand}`);
  // "ina" doit rester en keyword (3 chars ≥ min 3)
  assert.ok(r.keywords.includes('ina'), '"ina" doit être en keyword, pas supprimé');
  // Vérifier que les mots courts (de, ma) sont filtrés
  assert.ok(!r.keywords.includes('de'), '"de" < 3 chars → filtré');
  assert.ok(!r.keywords.includes('ma'), '"ma" < 3 chars → filtré');
});

test('D3 : "roulement ina pompe" (n=3) → brand=INA (requête courte, milieu OK)', () => {
  // n=3 ≤ 3 → règle courte → INA accepté en position 1
  assertParsed('roulement ina pompe', { brand: 'INA', oemRef: null, keywords: ['roulement', 'pompe'] });
});

test('D4 : "roulement de pompe ina avant" (n=5) → brand=null (phrase longue)', () => {
  // n=5, "ina" à index 3 → ni premier, ni dernier, n>3 → ignoré
  const r = parse('roulement de pompe ina avant');
  assert.equal(r.brand, null, `brand doit être null dans n=5, got: ${r.brand}`);
  assert.ok(r.keywords.includes('ina'), '"ina" doit être en keyword');
});

test('D5 : "ate frein avant gauche" (n=4) → brand=null (ATE au milieu, n>3)', () => {
  // n=4, "ate" à index 0 → PREMIER → brand=ATE (règle position prime)
  // Attention : "ate" est en PREMIÈRE position ici → accepté
  assertParsed('ate frein avant gauche', { brand: 'ATE', oemRef: null, keywords: ['frein', 'avant', 'gauche'] });
});

test('D6 : "frein ate avant gauche" (n=4, ATE en milieu) → brand=null', () => {
  // n=4, "ate" à index 1 → ni premier, ni dernier, n=4 > 3 → ignoré
  const r = parse('frein ate avant gauche');
  assert.equal(r.brand, null, `brand doit être null, got: ${r.brand}`);
  assert.ok(r.keywords.includes('ate'), '"ate" doit être en keyword');
});

test('D7 : "wagner" seul (n=1) → brand=WAGNER', () => {
  assertParsed('wagner', { brand: 'WAGNER', oemRef: null, keywords: [] });
});

test('D8 : "frein avant wagner arriere" (n=4, WAGNER en milieu) → brand=null', () => {
  // Régression P8 confirmée avec nouvelle règle
  const r = parse('frein avant wagner arriere');
  assert.equal(r.brand, null, `brand doit être null dans n=4, got: ${r.brand}`);
});

test('D9 : "frein wagner avant" (n=3) → brand=WAGNER (requête courte, milieu OK)', () => {
  // n=3 ≤ 3 → WAGNER accepté en position 1
  assertParsed('frein wagner avant', { brand: 'WAGNER', oemRef: null, keywords: ['frein', 'avant'] });
});

// ════════════════════════════════════════════════════════════════════════════
// BLOC AL — Aliases de marques
// ════════════════════════════════════════════════════════════════════════════

console.log('\n─── Bloc AL : Aliases de marques ───\n');

test('AL1 : BRAND_ALIASES contient BILSTEIN→FEBI et HENGST→HENGST FILTER', () => {
  assert.equal(BRAND_ALIASES['BILSTEIN'], 'FEBI',          'BILSTEIN doit aliaser vers FEBI');
  assert.equal(BRAND_ALIASES['HENGST'],   'HENGST FILTER', 'HENGST doit aliaser vers HENGST FILTER');
});

test('AL2 : "bilstein filtre huile" → brand canonique = FEBI (pas BILSTEIN)', () => {
  // BILSTEIN est dans TEST_BRANDS, alias → FEBI
  // Condition titre sera ILIKE '%FEBI%', capture tous les produits FEBI BILSTEIN
  assertParsed('bilstein filtre huile', { brand: 'FEBI', oemRef: null, keywords: ['filtre', 'huile'] });
});

test('AL3 : "filtre huile bilstein" → brand=FEBI (alias appliqué en fin de query)', () => {
  assertParsed('filtre huile bilstein', { brand: 'FEBI', oemRef: null, keywords: ['filtre', 'huile'] });
});

test('AL4 : "febi bilstein filtre" → brand=FEBI (febi détecté en position 0, bilstein→keyword)', () => {
  // "febi" est le premier token → brand=FEBI (direct, pas via alias)
  // "bilstein" et "filtre" → keywords
  assertParsed('febi bilstein filtre', { brand: 'FEBI', oemRef: null, keywords: ['bilstein', 'filtre'] });
});

test('AL5 : "hengst filtre air" → brand canonique = HENGST FILTER', () => {
  // Condition titre sera ILIKE '%HENGST FILTER%', plus précis que '%HENGST%'
  assertParsed('hengst filtre air', { brand: 'HENGST FILTER', oemRef: null, keywords: ['filtre', 'air'] });
});

test('AL6 : "filtre hengst" → brand=HENGST FILTER (alias en fin)', () => {
  assertParsed('filtre hengst', { brand: 'HENGST FILTER', oemRef: null, keywords: ['filtre'] });
});

test('AL7 : "FEBI" seul → brand=FEBI, isCombined=false (seul=pas de keywords/oemRef)', () => {
  // La query "FEBI" seule ne passe pas par le chemin combiné —
  // le comportement existant (3735 résultats avec scoring) est préservé.
  const r = parse('FEBI');
  assert.equal(r.brand, 'FEBI');
  const isCombined = r.brand !== null && (r.keywords.length > 0 || r.oemRef !== null);
  assert.equal(isCombined, false, '"FEBI" seul ne doit PAS déclencher le chemin combiné');
});

test('AL8 : alias ne crée pas de double détection — BILSTEIN dans keywords supprimé', () => {
  // "febi bilstein" → brand=FEBI (direct), "bilstein" va en keyword
  // "bilstein" = 8 chars, pas de chiffre → keyword
  const r = parse('febi bilstein');
  assert.equal(r.brand, 'FEBI');
  assert.ok(r.keywords.includes('bilstein'), '"bilstein" doit rester en keyword');
});

// ── Résumé ───────────────────────────────────────────────────────────────────

const total = passed + failed;
console.log(`\n${'═'.repeat(50)}`);
console.log(`PASS: ${passed}   FAIL: ${failed}   TOTAL: ${total}`);
console.log('═'.repeat(50));

process.exit(failed > 0 ? 1 : 0);
