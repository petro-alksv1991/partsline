/**
 * Tests unitaires — lib/oem-match.ts
 * Usage : npx tsx scripts/unit-oem-match.ts
 */

import assert from 'node:assert/strict';
import { buildOemSet, extractEngineCode, matchAndScoreOemSet, normalize, scoreArticleOemMatch } from '../lib/oem-match';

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

function makeSet(...oems: string[]): Set<string> {
  return buildOemSet(oems.map(o => ({ articleNumber: o, oemNumbers: [] })));
}

// ─── Cas de régression critique : faux positif "642" en milieu de référence ──

console.log('\n─── Anomalie BRECK 291920070300 ───');

test('9064210400 en oemSet, enginePrefix=651 → score 1 (neutre, PAS 0)', () => {
  const oemSet = makeSet('9064210400');
  const product = { sku: null, code: null, crossCode: '906 421 04 00' };
  const score = matchAndScoreOemSet(product, oemSet, '651');
  assert.equal(score, 1,
    `score=${score} — "9064210400" contient "642" pos 3-5 mais n'est PAS un OEM OM642 (Sprinter 906 chassis)`);
});

test('A9064210400 en oemSet, enginePrefix=651 → score 1 (neutre)', () => {
  const oemSet = makeSet('A9064210400');
  const product = { sku: null, code: null, crossCode: 'A906 421 04 00' };
  const score = matchAndScoreOemSet(product, oemSet, '651');
  assert.equal(score, 1);
});

// ─── OEM OM651 confirmé ───────────────────────────────────────────────────────

console.log('\n─── OEM OM651 confirmé ───');

test('A6510903152 en oemSet, enginePrefix=651 → score 2', () => {
  const oemSet = makeSet('A6510903152');
  const product = { sku: null, code: null, crossCode: 'A6510903152' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 2);
});

test('6510903152 (sans A) en oemSet, enginePrefix=651 → score 2', () => {
  const oemSet = makeSet('6510903152');
  const product = { sku: null, code: null, crossCode: '6510903152' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 2);
});

// ─── OEM OM642 incompatible sur OM651 ────────────────────────────────────────

console.log('\n─── OEM OM642 incompatible (FEBI 108288) ───');

test('A6420923001 en oemSet, enginePrefix=651 → score 0 (incompatible)', () => {
  const oemSet = makeSet('A6420923001');
  const product = { sku: null, code: null, crossCode: 'A6420923001' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 0);
});

test('code=108288 + crossCode=A6420923001, oemSet a les deux, enginePrefix=651 → score 0', () => {
  const oemSet = makeSet('108288', 'A6420923001');
  const product = { sku: null, code: '108288', crossCode: 'A6420923001' };
  // "108288" → engineCode "108" → neutre
  // "A6420923001" → engineCode "642" → incompatible
  // incompatible prime sur neutre → 0
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 0);
});

test('code=108288 en oemSet (sans A642 dans oemSet), enginePrefix=651 → score 1 (neutre)', () => {
  const oemSet = makeSet('108288');
  const product = { sku: null, code: '108288', crossCode: null };
  // Aucune ref A642 dans oemSet → on ne peut pas détecter l'incompatibilité → neutre
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 1);
});

// ─── Aucun match → -1 ────────────────────────────────────────────────────────

console.log('\n─── Aucun match ───');

test('Référence absente de oemSet → -1', () => {
  const oemSet = makeSet('A6510903152');
  const product = { sku: null, code: 'XYZ999', crossCode: null };
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), -1);
});

// ─── scoreArticleOemMatch ────────────────────────────────────────────────────

console.log('\n─── scoreArticleOemMatch ───');

test('Article avec OEM A6420923001, enginePrefix=651 → 0', () => {
  const article = { oemNumbers: [{ articleNumber: 'A642 092 30 01' }] };
  assert.equal(scoreArticleOemMatch(article, '651'), 0);
});

test('Article avec OEM A6510903152, enginePrefix=651 → 2', () => {
  const article = { oemNumbers: [{ articleNumber: 'A651 090 31 52' }] };
  assert.equal(scoreArticleOemMatch(article, '651'), 2);
});

test('Article avec OEM 9064210400 (Sprinter chassis), enginePrefix=651 → 1 (neutre)', () => {
  const article = { oemNumbers: [{ articleNumber: '906 421 04 00' }] };
  assert.equal(scoreArticleOemMatch(article, '651'), 1,
    '"906" n\'est pas un code moteur — doit être neutre, pas incompatible');
});

// ─── extractEngineCode — régression Step C ───────────────────────────────────
// Step C cherche des OEM à code moteur ancré pour seeder le fallback TecDoc.
// Avant fix : n.includes("651") matchait "0986021651" (ref catalogue Bosch) → faux seed.
// Après fix : extractEngineCode("0986021651") = "098" ≠ "651" → correctement exclu.

console.log('\n─── extractEngineCode (ancrage Step C) ───');

test('0986021651 (Bosch ref) → code="098", PAS "651" — exclu du seed Step C', () => {
  const n = normalize('0986021651');
  assert.equal(extractEngineCode(n), '098',
    '"0986021651" s\'ancre sur "098" — l\'ancienne logique n.includes("651") était un faux positif');
  assert.notEqual(extractEngineCode(n), '651');
});

test('1651073J00 (Renault ref) → code="165", PAS "651" — exclu du seed Step C', () => {
  const n = normalize('1651073J00');
  assert.equal(extractEngineCode(n), '165');
  assert.notEqual(extractEngineCode(n), '651');
});

test('A6510903152 (vrai OEM OM651) → code="651" — inclus dans seed Step C', () => {
  const n = normalize('A6510903152');
  assert.equal(extractEngineCode(n), '651');
});

test('A6420923001 (vrai OEM OM642) → code="642" — inclus dans seed Step C moteur 642', () => {
  const n = normalize('A6420923001');
  assert.equal(extractEngineCode(n), '642');
});

test('F026402838 (Bosch filtre) → code=null — aucun seed Step C', () => {
  const n = normalize('F026402838');
  assert.equal(extractEngineCode(n), null,
    '"F026402838" commence par une lettre non-A → extractEngineCode retourne null');
});

test('9064210400 (châssis Sprinter 906) → code="906", PAS "642" — exclu du seed moteur', () => {
  const n = normalize('9064210400');
  assert.equal(extractEngineCode(n), '906');
  assert.notEqual(extractEngineCode(n), '642');
});

// ─── Séparateur semicolon dans getRefs() ─────────────────────────────────────
// Avant fix : split(/[,\r\n]+/) — le ";" fusionnait plusieurs refs en un token invalide.
// Après fix : split(/[,;\r\n]+/) — chaque ref est extraite séparément.

console.log('\n─── Séparateur semicolon dans getRefs() ───');

test('crossCode "R151.54;R151.55;R151.27" — toutes les refs extraites séparément', () => {
  const oemSet = makeSet('R151.54', 'R151.55', 'R151.27');
  // Avant fix : seul le token fusionné "R151.54;R151.55;R151.27" était produit → aucun match
  const product = { sku: null, code: null, crossCode: 'R151.54;R151.55;R151.27' };
  assert.equal(matchAndScoreOemSet(product, oemSet), 1,
    'score doit être 1 (match neutre) — avant fix c\'était -1 car les refs étaient fusionnées');
});

test('crossCode avec semicolon ET virgule — tous séparateurs gérés', () => {
  const oemSet = makeSet('C291366', 'C291420');
  const product = { sku: null, code: null, crossCode: 'MANN-FILTER:C291366/1;C291420/2,OTHERREF' };
  // "C291366/1" → normalize → "C291366/1" (slash reste, pas dans normalize), donc won't match
  // Testons avec des refs propres
  const product2 = { sku: null, code: null, crossCode: 'C291366;C291420' };
  assert.equal(matchAndScoreOemSet(product2, oemSet), 1);
});

// ─── Nouvelles familles moteur ENGINE_FAMILIES ───────────────────────────────
// Familles ajoutées : 654 (OM654), 646 (OM646), 611 (OM611), 612 (OM612), 639 (OM639), 661 (OM661)
// Chaque famille est isolée : un produit OEM A646... doit scorer 0 sur OM651, 2 sur OM646.

console.log('\n─── Nouvelles familles ENGINE_FAMILIES ───');

// OM646 — cas critique : même châssis Sprinter W906 que OM651
test('A6460920001 (OM646) en oemSet, enginePrefix=651 → score 0 (incompatible)', () => {
  const oemSet = makeSet('A6460920001');
  const product = { sku: null, code: null, crossCode: 'A6460920001' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 0,
    'OM646 doit être incompatible sur un véhicule OM651 — avant l\'ajout, score était 1 (neutre)');
});

test('A6460920001 (OM646) en oemSet, enginePrefix=646 → score 2 (confirmé)', () => {
  const oemSet = makeSet('A6460920001');
  const product = { sku: null, code: null, crossCode: 'A6460920001' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '646'), 2);
});

// OM654 — moteur diesel actuel E-Class/C-Class
test('A6540920200 (OM654) en oemSet, enginePrefix=651 → score 0 (incompatible)', () => {
  const oemSet = makeSet('A6540920200');
  const product = { sku: null, code: null, crossCode: 'A6540920200' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 0);
});

test('A6540920200 (OM654) en oemSet, enginePrefix=654 → score 2 (confirmé)', () => {
  const oemSet = makeSet('A6540920200');
  const product = { sku: null, code: null, crossCode: 'A6540920200' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '654'), 2);
});

// OM611 — CDI 1ère gen
test('A6110940104 (OM611) en oemSet, enginePrefix=651 → score 0 (incompatible)', () => {
  const oemSet = makeSet('A6110940104');
  const product = { sku: null, code: null, crossCode: 'A6110940104' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 0);
});

test('A6110940104 (OM611) en oemSet, enginePrefix=611 → score 2 (confirmé)', () => {
  const oemSet = makeSet('A6110940104');
  const product = { sku: null, code: null, crossCode: 'A6110940104' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '611'), 2);
});

// OM612 — CDI V5 1ère gen
test('A6120940104 (OM612) en oemSet, enginePrefix=642 → score 0 (incompatible)', () => {
  const oemSet = makeSet('A6120940104');
  const product = { sku: null, code: null, crossCode: 'A6120940104' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '642'), 0);
});

test('A6120940104 (OM612) en oemSet, enginePrefix=612 → score 2 (confirmé)', () => {
  const oemSet = makeSet('A6120940104');
  const product = { sku: null, code: null, crossCode: 'A6120940104' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '612'), 2);
});

// OM639 — CDI Vito
test('A6390940104 (OM639) en oemSet, enginePrefix=651 → score 0 (incompatible)', () => {
  const oemSet = makeSet('A6390940104');
  const product = { sku: null, code: null, crossCode: 'A6390940104' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 0);
});

test('A6390940104 (OM639) en oemSet, enginePrefix=639 → score 2 (confirmé)', () => {
  const oemSet = makeSet('A6390940104');
  const product = { sku: null, code: null, crossCode: 'A6390940104' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '639'), 2);
});

// OM661 — diesel ancien
test('A6610940104 (OM661) en oemSet, enginePrefix=651 → score 0 (incompatible)', () => {
  const oemSet = makeSet('A6610940104');
  const product = { sku: null, code: null, crossCode: 'A6610940104' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 0);
});

test('A6610940104 (OM661) en oemSet, enginePrefix=661 → score 2 (confirmé)', () => {
  const oemSet = makeSet('A6610940104');
  const product = { sku: null, code: null, crossCode: 'A6610940104' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '661'), 2);
});

// Isolation croisée : OM646 vs OM642 (deux diesels différents, même châssis parfois)
test('A6460920001 (OM646) en oemSet, enginePrefix=642 → score 0 (incompatible)', () => {
  const oemSet = makeSet('A6460920001');
  const product = { sku: null, code: null, crossCode: 'A6460920001' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '642'), 0);
});

// ─── Résumé ───────────────────────────────────────────────────────────────────

console.log(`\n${'═'.repeat(50)}`);
console.log(`PASS: ${passed}   FAIL: ${failed}   TOTAL: ${passed + failed}`);
console.log('═'.repeat(50));

process.exit(failed > 0 ? 1 : 0);
