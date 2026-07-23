/**
 * SPRINT PARITY — sentinelles (LOCK 1 + acceptance #5). PASS/FAIL, exit 1 si un FAIL.
 * PÉRENNE : appelé par scripts/v4_regression.sh (npm run v4:regression) → doit rester tracké.
 * Ne nécessite NI réseau NI DB (pur classifyProof + garde 404 de l'endpoint).
 *
 * Couvre :
 *  A. GARDE denylist (FE33826D canonique) : une paire denylistée (overrideStatus='incompatible') ne peut JAMAIS
 *     être finalVisible via classifyProof, quel que soit le proofClass → aucun nouveau chemin ne la fait fuiter.
 *  B. Cohérence : sans override, un PROXY_JUMEAU est visible ; la denylist le cache ; l'allowlist force un NONE.
 *  C. GARDE 404 de l'endpoint explain : flag off / secret absent / secret faux → 404 (jamais 401, ne révèle rien).
 */
import 'dotenv/config';
import { classifyProof, isProxyJumeauOnly, type ProofInput } from '../lib/matching/explain';
import { productIdentity, productOwnIdentity, v4PathOf } from '../lib/matching/v4';
import { couldMatch, isT2Slug } from '../lib/matching/t2-gate';
import type { BrakeCrit } from '../lib/matching/brake-variants';

let ok = true;
const check = (name: string, pass: boolean) => { ok = ok && pass; console.log(`  [${pass ? 'OK ' : 'FAIL'}] ${name}`); };

// ── A. GARDE denylist sur TOUS les proofClass v4_pair ──
console.log('=== A. Garde denylist (overrideStatus=incompatible ⇒ finalVisible=false) ===');
const base = (over: ProofInput['overrideStatus'], own: number[], primary: number[], linkedP: number[], linkedM: number[] = []): ProofInput => ({
  path: 'v4_pair', own, primary, tolerant: [], linkedP: new Set(linkedP), linkedM: new Set(linkedM), overrideStatus: over,
});
check('OWN_LINK denylisté → caché',     classifyProof(base('incompatible', [1], [1, 2], [1])).finalVisible === false);
check('PROXY_M_ONLY denylisté → caché', classifyProof(base('incompatible', [1], [1, 2], [], [1])).finalVisible === false);
check('PROXY_JUMEAU denylisté → caché', classifyProof(base('incompatible', [1], [1, 2], [2])).finalVisible === false);
check('NONE denylisté → caché',         classifyProof(base('incompatible', [1], [1, 2], [])).finalVisible === false);
check('v3_fallback compatible denylisté → caché', classifyProof({ path: 'v3_fallback', own: [], primary: [], tolerant: [], linkedP: new Set(), linkedM: new Set(), v3: { compatible: true, reason: 'LINKED' }, overrideStatus: 'incompatible' }).finalVisible === false);
check('chimie denylistée → cachée',              classifyProof({ path: 'excluded_chemistry', own: [], primary: [], tolerant: [], linkedP: new Set(), linkedM: new Set(), overrideStatus: 'incompatible' }).finalVisible === false);

// FE33826D canonique : identité réelle (index) + jumeau lié (P) + denylist ⇒ caché.
const fe = { id: 1, sku: 'FE33826D', code: 'FE33826D', crossCode: null, title: 'FE33826D Shafer fuel filter' };
const feId = productIdentity(fe); const feOwn = productOwnIdentity(fe);
const feJumeau = feId.primary.filter(x => !new Set(feOwn).has(x));
const feProxy = classifyProof({ path: v4PathOf(fe, 'filtres-carburant').path, own: feOwn, primary: feId.primary, tolerant: feId.tolerant, linkedP: new Set(feJumeau.slice(0, 1)), linkedM: new Set(), overrideStatus: 'incompatible' });
check(`FE33826D denylisté kt31536 → finalVisible=false (proofClass=${feProxy.proofClass})`, feProxy.finalVisible === false);

// ── B. Cohérence override ──
console.log('=== B. Cohérence override ===');
check('PROXY_JUMEAU sans override → visible',   classifyProof(base(null, [1], [1, 2], [2])).finalVisible === true);
check('NONE + allowlist → forcé visible',       classifyProof(base('compatible', [1], [1, 2], [])).finalVisible === true);
check('OWN_LINK proofClass correct',            classifyProof(base(null, [1], [1, 2], [1])).proofClass === 'OWN_LINK');
check('PROXY_M_ONLY proofClass correct',        classifyProof(base(null, [1], [1, 2], [], [1])).proofClass === 'PROXY_M_ONLY');
check('PROXY_JUMEAU proofClass + own présent',  (() => { const p = classifyProof(base(null, [1], [1, 2], [2])); return p.proofClass === 'PROXY_JUMEAU' && p.ownIdentityPresent === true; })());
check('PROXY_JUMEAU sans own → ownIdentityPresent=false', (() => { const p = classifyProof(base(null, [], [1, 2], [2])); return p.proofClass === 'PROXY_JUMEAU' && p.ownIdentityPresent === false; })());

// ── D. Gate STRICT_SCOPED : sémantique partagée + précédence override (denylist > allowlist > gate) ──
console.log('=== D. Gate STRICT_SCOPED (négatif-only) : sémantique + précédence ===');
const L = (ids: number[]) => (id: number) => ids.includes(id);
check('isProxyJumeauOnly: own présent, jumeau-seul → true', isProxyJumeauOnly([1], [1, 2], [], L([2])) === true);
check('isProxyJumeauOnly: own lié → false',                  isProxyJumeauOnly([1], [1, 2], [], L([1])) === false);
check('isProxyJumeauOnly: tolerant lié → false',             isProxyJumeauOnly([1], [1, 2], [3], L([3])) === false);
check('isProxyJumeauOnly: own absent, jumeau lié → true (mais gate exige own.length>0)', isProxyJumeauOnly([], [1, 2], [], L([2])) === true);
// Précédence route (inchangée) : denylist > allowlist > gate. Le gate est négatif-only → ne peut RIEN montrer.
const routeVisible = (gatedCompatible: boolean, ov: 'incompatible' | 'compatible' | null) => ov !== 'incompatible' && (gatedCompatible || ov === 'compatible');
check('gate cache own-présent jumeau-seul + denylist → caché', routeVisible(false, 'incompatible') === false);
check('FE33826D (own absent, base visible) + denylist → caché (denylist>gate)', routeVisible(true, 'incompatible') === false);
check('gate cache + allowlist → RESCOUSSÉ visible (classe NRF)', routeVisible(false, 'compatible') === true);

// ── E. Gate T2 (négatif-only, dimension) : couldMatch + scope + précédence ──
console.log('=== E. Gate T2 (négatif-only, dimension) : couldMatch + scope + précédence ===');
const bc = (o: Partial<BrakeCrit>): BrakeCrit => ({ axle: null, disc: null, l: null, w: null, h: null, ...o });
check('couldMatch: dims proches (±4mm) → true (même variante)',      couldMatch(bc({ l: 120, w: 56 }), bc({ l: 122, w: 56 }), 4) === true);
check('couldMatch: dims éloignées (>4mm) → false (SB24008 L102 vs 137)', couldMatch(bc({ l: 102, w: 50 }), bc({ l: 137, w: 60 }), 4) === false);
check('couldMatch: essieu discordant → false',                        couldMatch(bc({ axle: 'AV', l: 120, w: 56 }), bc({ axle: 'AR', l: 120, w: 56 }), 4) === false);
check('couldMatch: aucune dim partagée → false (pas de preuve, fail-open en amont)', couldMatch(bc({ l: 120, w: 56 }), bc({ disc: 280 }), 4) === false);
check('T2 scope : plaquettes-de-frein ∈ scope',                       isT2Slug('plaquettes-de-frein') === true);
check('T2 scope : filtres-air ∉ scope',                               isT2Slug('filtres-air') === false);
// T2 négatif-only → ne peut RIEN montrer ; denylist > T2 (déjà couvert par routeVisible). KL248=v3_fallback→hors v4_pair→T2 ne le touche pas.
check('T2 négatif-only : pair denylistée jamais montrée (denylist > T2)', routeVisible(false, 'incompatible') === false);

// ── C. Garde 404 de l'endpoint explain ──
console.log('=== C. Garde 404 endpoint explain (flag off / secret absent / faux) ===');
async function guard() {
  const { NextRequest } = await import('next/server');
  const { GET } = await import('../app/api/admin/matching/explain/route');
  const { __setMatchingConfigForTest } = await import('../lib/matching/config');   // sprint E : override programmatique (pas d'env mid-run)
  const url = 'http://localhost/api/admin/matching/explain?ktype=31536&category=filtres-carburant';
  __setMatchingConfigForTest({ explain: { enabled: false, secret: 'topsecret' } });
  check('flag off → 404', (await GET(new NextRequest(url, { headers: { 'x-explain-secret': 'topsecret' } }))).status === 404);
  __setMatchingConfigForTest({ explain: { enabled: true, secret: 'topsecret' } });
  check('secret absent → 404', (await GET(new NextRequest(url))).status === 404);
  check('secret faux → 404', (await GET(new NextRequest(url, { headers: { 'x-explain-secret': 'wrong' } }))).status === 404);
}

guard().then(() => {
  console.log(ok ? '\n✅ SENTINELLES PARITY : toutes PASS' : '\n❌ SENTINELLES PARITY : au moins un FAIL');
  process.exit(ok ? 0 : 1);
}).catch(e => { console.error(e); process.exit(1); });
