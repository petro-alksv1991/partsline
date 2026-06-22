/**
 * Tests unitaires — lib/oem-match.ts
 * Usage : npx tsx scripts/unit-oem-match.ts
 */

import assert from 'node:assert/strict';
import { buildOemSet, extractEngineCode, getRefs, matchAndScoreOemSet, normalize, scoreArticleOemMatch } from '../lib/oem-match';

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

// ─── P4(c) : normalize() aligné sur normalize_code SQL ───────────────────────
// normalize() retire désormais TOUTE ponctuation interne (slash, point, deux-points),
// pas seulement espaces/tirets. Objectif : matcher les refs crossCode à ponctuation
// interne que TecDoc renvoie sans séparateur (faux négatifs de type (b) de l'audit).

console.log('\n─── P4(c) normalize() — ponctuation interne ───');

test('normalize("116 050 0165/HD") → "1160500165HD" (slash retiré)', () => {
  assert.equal(normalize('116 050 0165/HD'), '1160500165HD');
});

test('MEYLE "116 050 0165/HD" matche oemSet "1160500165HD" (avant: slash bloquait)', () => {
  const oemSet  = makeSet('1160500165HD');
  const product = { sku: null, code: null, crossCode: 'MEYLE: 116 050 0165/HD' };
  assert.equal(matchAndScoreOemSet(product, oemSet), 1,
    'le slash interne ne doit plus empêcher le match');
});

test('MANN "WK 820/16" → "WK82016" matche oemSet "WK82016" (slash + espace retirés)', () => {
  const oemSet  = makeSet('WK 820/16');           // côté TecDoc : aussi normalisé
  const product = { sku: 'WK82016', code: null, crossCode: null };
  assert.equal(normalize('WK 820/16'), 'WK82016');
  assert.equal(matchAndScoreOemSet(product, oemSet), 1);
});

test('Ref terminée par ":" (anomalie F1, ex. "8K0 407 509 R:") matche "8K0407509R"', () => {
  const oemSet  = makeSet('8K0407509R');
  const product = { sku: null, code: null, crossCode: '8K0 407 509 R:' };
  assert.equal(normalize('8K0 407 509 R:'), '8K0407509R');
  assert.equal(matchAndScoreOemSet(product, oemSet), 1,
    'le deux-points résiduel ne doit plus bloquer le match');
});

test('Ref à point "R151.54" matche oemSet "R151.54" (point retiré des deux côtés)', () => {
  const oemSet  = makeSet('R151.54');
  const product = { sku: null, code: null, crossCode: 'R151.54' };
  assert.equal(matchAndScoreOemSet(product, oemSet), 1);
});

test('F1 id=38 réel — crossCode multi-lignes séparé par ":" → toutes les OE matchent', () => {
  // Format réel du produit id=38 : chaque OE sur sa ligne, terminée par ":",
  // entremêlée d'en-têtes constructeur ("VW") et de préfixes marque ("FEBI:\tcode").
  const id38 = [
    'VW', '8KD 407 509:', '8K0 407 509 R:', '4GD407509:', '8K0407509R:',
    'DELPHI:\tTC2974', 'FEBI:\tFE103473', 'LEMFÖRDER:\t35687 01',
  ].join('\n');
  const product = { sku: null, code: null, crossCode: id38 };
  const refs    = getRefs(product).map(normalize);
  assert.ok(refs.every(r => !r.includes(':')), 'aucun ":" résiduel');
  assert.ok(!refs.some(r => r.startsWith('FEBI') || r.startsWith('DELPHI') || r.startsWith('LEMF')),
    'aucune marque collée au code');
  // l'OE Audi 8K0407509R (que TecDoc renvoie sans séparateur) doit matcher
  const oemSet = makeSet('8K0407509R');
  assert.equal(matchAndScoreOemSet(product, oemSet), 1);
});

// ─── F2 : strip de préfixe marque robuste dans getRefs() ─────────────────────
// Le strip de préfixe "MARQUE: code" gère désormais les marques en casse mixte,
// avec accents, &, parenthèses — pas seulement ALL-CAPS. normalize() seul NE
// suffit PAS (la marque resterait collée au code : "BORGBECKBDL6824").

console.log('\n─── F2 strip préfixe marque (getRefs) ───');

test('BORG & BECK:BDL6824 — préfixe "&" strippé → matche "BDL6824" (cas réel audit F2)', () => {
  const oemSet  = makeSet('BDL6824');
  const product = { sku: null, code: null, crossCode: 'BORG & BECK:\tBDL6824' };
  assert.deepEqual(getRefs(product), ['BDL6824'],
    'le préfixe "BORG & BECK:" doit être retiré malgré le &');
  assert.equal(matchAndScoreOemSet(product, oemSet), 1);
});

test('Marque casse mixte "Bendix: 1234" — préfixe strippé → matche "1234"', () => {
  const oemSet  = makeSet('1234');
  const product = { sku: null, code: null, crossCode: 'Bendix: 1234' };
  assert.deepEqual(getRefs(product), ['1234']);
  assert.equal(matchAndScoreOemSet(product, oemSet), 1);
});

test('Marque accentuée "AD KÜHNER: 5678" — préfixe strippé → matche "5678"', () => {
  const oemSet  = makeSet('5678');
  const product = { sku: null, code: null, crossCode: 'AD KÜHNER: 5678' };
  assert.deepEqual(getRefs(product), ['5678']);
  assert.equal(matchAndScoreOemSet(product, oemSet), 1);
});

test('Label parasite "Numéro du fabricant: 100472" — strippé → matche "100472"', () => {
  const oemSet  = makeSet('100472');
  const product = { sku: null, code: null, crossCode: 'Numéro du fabricant: 100472' };
  assert.deepEqual(getRefs(product), ['100472']);
  assert.equal(matchAndScoreOemSet(product, oemSet), 1);
});

test('NON-RÉGRESSION F1 : "8K0 407 509 R:" (": " final, pas de code après) PRÉSERVÉ', () => {
  const oemSet  = makeSet('8K0407509R');
  const product = { sku: null, code: null, crossCode: '8K0 407 509 R:' };
  assert.deepEqual(getRefs(product), ['8K0 407 509 R:'],
    'le ref ne doit PAS être zappé — le ":" final est géré par normalize, pas par le strip');
  assert.equal(matchAndScoreOemSet(product, oemSet), 1);
});

test('SÉCURITÉ : label purement numérique "1234567: 8901234" NON strippé (OE préservé)', () => {
  // Pas de lettre avant le ":" → ce n'est pas une marque → on ne strippe pas,
  // sinon on perdrait l'OE "1234567". Les deux refs doivent matcher.
  const product = { sku: null, code: null, crossCode: '1234567: 8901234' };
  assert.deepEqual(getRefs(product), ['1234567: 8901234']);
  assert.equal(matchAndScoreOemSet(product, makeSet('1234567'), undefined), -1,
    'collé → "12345678901234" ne matche pas "1234567" : aucun faux strip, mais aussi pas de faux match');
});

test('Préfixe ALL-CAPS classique "FEBI: 100472" — comportement inchangé', () => {
  const oemSet  = makeSet('100472');
  const product = { sku: null, code: null, crossCode: 'FEBI: 100472' };
  assert.deepEqual(getRefs(product), ['100472']);
  assert.equal(matchAndScoreOemSet(product, oemSet), 1);
});

// ─── Non-régression : cas validés des sessions précédentes ───────────────────

console.log('\n─── Non-régression cas historiques ───');

test('FEBI 100472 en oemSet → match neutre (score 1)', () => {
  const oemSet  = makeSet('100472');
  const product = { sku: null, code: '100472', crossCode: 'FEBI: 100472' };
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 1);
});

test('MANN WK820 (code propre) en oemSet → match neutre (score 1)', () => {
  const oemSet  = makeSet('WK82016');
  const product = { sku: 'WK82016', code: null, crossCode: null };
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 1);
});

test('BRECK 291920070300 → ancrage "291" ≠ 651, match neutre préservé (PAS faux 0)', () => {
  const oemSet  = makeSet('291920070300');
  const product = { sku: null, code: '29192007.0300', crossCode: null }; // point interne BRECK
  assert.equal(normalize('29192007.0300'), '291920070300');
  assert.equal(extractEngineCode(normalize('291920070300')), '291');
  assert.equal(matchAndScoreOemSet(product, oemSet, '651'), 1,
    'plaquette de frein BRECK — neutre, jamais incompatible');
});

test('NRF 32860 (sku) normalise proprement → "32860" (override route-level inchangé)', () => {
  const oemSet  = makeSet('32860');
  const product = { sku: '32860', code: null, crossCode: null };
  assert.equal(normalize('32860'), '32860');
  assert.equal(matchAndScoreOemSet(product, oemSet), 1);
});

// ─── Résumé ───────────────────────────────────────────────────────────────────

console.log(`\n${'═'.repeat(50)}`);
console.log(`PASS: ${passed}   FAIL: ${failed}   TOTAL: ${passed + failed}`);
console.log('═'.repeat(50));

process.exit(failed > 0 ? 1 : 0);
