/**
 * Tests d'intégration — fallback flou pg_trgm (lib/fuzzy-search.ts)
 * Nécessite une DB avec pg_trgm. Usage :
 *   DATABASE_URL=postgresql://partsline:partsline@localhost:5432/partsline npx tsx scripts/test-fuzzy-search.ts
 *
 * Organisé par catégorie (cf. demande fondateur) :
 *   C1 marques fréquentes — faute 1 lettre        C5 multi-mots, faute sur 1 terme
 *   C2 mots de catégorie FR — faute 1 lettre       C6 accents / inversions mobiles
 *   C3 fautes 2+ erreurs / dégradés (limites)       C7 volume borné
 *   C4 faux positifs (confusions à éviter)
 *
 * Le tableau imprime les scores word_similarity RÉELS (self vs cible, otherMax = plafond
 * faux positif, n@0.5 = volume). Les assertions dures garantissent : must-find, limites
 * documentées (miss attendu), absence de faux positif, volume borné.
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { fuzzyTokens, fuzzyTitleSearch, FUZZY_SIM_THRESHOLD, deaccent } from '../lib/fuzzy-search';

const TDA = Prisma.sql`translate(lower(title), 'àâäáãéèêëíìîïóòôöõúùûüçñÿ', 'aaaaaeeeeiiiiooooouuuucny')`;

let passed = 0, failed = 0;
const fails: string[] = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); passed++; }
  catch (e) { failed++; const m = e instanceof Error ? e.message : String(e); fails.push(`${name} — ${m}`); }
}
function assert(c: boolean, m: string) { if (!c) throw new Error(m); }

async function bestSim(token: string, where: Prisma.Sql): Promise<number> {
  const r = await prisma.$queryRaw<{ s: number | null }[]>`
    SELECT max(word_similarity(${deaccent(token)}, ${TDA}))::float8 AS s
    FROM "Product" WHERE "isActive" AND ${where}`;
  return r[0]?.s ?? 0;
}
async function countAt(token: string, thr: number): Promise<number> {
  const r = await prisma.$queryRaw<{ c: bigint }[]>`
    SELECT count(*) AS c FROM "Product"
    WHERE "isActive" AND word_similarity(${deaccent(token)}, ${TDA}) >= ${thr}`;
  return Number(r[0]?.c ?? 0);
}
async function titlesFor(ids: number[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await prisma.product.findMany({ where: { id: { in: ids } }, select: { title: true } });
  return rows.map(r => r.title.toLowerCase());
}

type Expect = 'find' | 'limit' | 'neutral';
interface Row { cat: string; token: string; target: string; expect: Expect; }

// expect: 'find'=faute qui DOIT trouver ; 'limit'=faute hors capacité (miss documenté) ; 'neutral'=orthographe correcte
const ROWS: Row[] = [
  // ── C1 — marques fréquentes en titre, faute 1 lettre ──
  { cat: 'C1', token: 'feby',      target: 'febi',        expect: 'find' },
  { cat: 'C1', token: 'stelox',    target: 'stellox',     expect: 'find' },
  { cat: 'C1', token: 'stellx',    target: 'stellox',     expect: 'find' },
  { cat: 'C1', token: 'textr',     target: 'textar',      expect: 'find' },
  { cat: 'C1', token: 'delphy',    target: 'delphi',      expect: 'find' },
  { cat: 'C1', token: 'meyl',      target: 'meyle',       expect: 'find' },
  { cat: 'C1', token: 'hengs',     target: 'hengst',      expect: 'find' },
  { cat: 'C1', token: 'valeu',     target: 'valeo',       expect: 'find' },
  { cat: 'C1', token: 'nissen',    target: 'nissens',     expect: 'find' },
  { cat: 'C1', token: 'bosh',      target: 'bosch',       expect: 'find' },
  { cat: 'C1', token: 'sacs',      target: 'sachs',       expect: 'find' },
  { cat: 'C1', token: 'lemforder', target: 'lemförder',   expect: 'find' },
  // ── C2 — mots de catégorie FR, faute 1 lettre (+ neutres de contrôle) ──
  { cat: 'C2', token: 'amortiseur', target: 'amortisseur', expect: 'find' },
  { cat: 'C2', token: 'couroie',    target: 'courroie',    expect: 'find' },
  { cat: 'C2', token: 'embrayge',   target: 'embrayage',   expect: 'find' },
  { cat: 'C2', token: 'roulemnt',   target: 'roulement',   expect: 'find' },
  { cat: 'C2', token: 'plaquete',   target: 'plaquette',   expect: 'find' },
  { cat: 'C2', token: 'suspention', target: 'suspension',  expect: 'find' },
  { cat: 'C2', token: 'injecteur',  target: 'injecteur',   expect: 'neutral' },
  { cat: 'C2', token: 'radiateur',  target: 'radiateur',   expect: 'neutral' },
  { cat: 'C2', token: 'alternateur',target: 'alternateur', expect: 'neutral' },
  // ── C3 — 2+ erreurs / dégradés : certains passent, d'autres = limite documentée ──
  { cat: 'C3', token: 'boshc',        target: 'bosch',       expect: 'find'  },
  { cat: 'C3', token: 'febbi',        target: 'febi',        expect: 'find'  },
  { cat: 'C3', token: 'amortisseuur', target: 'amortisseur', expect: 'find'  },
  { cat: 'C3', token: 'plaqete',      target: 'plaquette',   expect: 'find'  },
  { cat: 'C3', token: 'fitre',        target: 'filtre',      expect: 'limit' }, // 0.444 < 0.5
  { cat: 'C3', token: 'amrtiseur',    target: 'amortisseur', expect: 'limit' }, // triple faute 0.467
  // ── C6 — accents / inversions mobiles (limites trigram) ──
  { cat: 'C6', token: 'demareur',  target: 'démarreur',   expect: 'find'  },  // cas original (accent é) → corrigé via deaccent
  { cat: 'C6', token: 'démarreur', target: 'démarreur',   expect: 'find'  },  // accent correct saisi, neutre
  { cat: 'C6', token: 'flitre',    target: 'filtre',      expect: 'limit' },  // transposition l/i 0.286
  { cat: 'C6', token: 'bsoch',     target: 'bosch',       expect: 'limit' },  // transposition b/s 0.200
];

async function main() {
  // ── Tableau de mesures réelles ───────────────────────────────────────────────
  console.log('\ncat  token         cible          self  otherFP  n@0.5  found  verdict');
  console.log('─'.repeat(78));
  for (const r of ROWS) {
    const self  = await bestSim(r.token, Prisma.sql`title ILIKE ${'%' + r.target + '%'}`);
    const other = await bestSim(r.token, Prisma.sql`title NOT ILIKE ${'%' + r.target + '%'}`);
    const n     = await countAt(r.token, FUZZY_SIM_THRESHOLD);
    const ids   = await fuzzyTitleSearch([r.token]);
    const titles = await titlesFor(ids);
    const found = titles.some(t => t.includes(r.target));
    const verdict =
      r.expect === 'limit' ? (self < FUZZY_SIM_THRESHOLD ? 'LIMITE✓' : 'LIMITE✗(passe)')
      : found ? 'OK' : 'MISS✗';
    console.log(
      `${r.cat}  ${r.token.padEnd(13)} ${r.target.padEnd(13)} ${self.toFixed(2)}  ${other.toFixed(2).padStart(6)}  ${String(n).padStart(5)}  ${String(found).padEnd(5)}  ${verdict}`,
    );

    // Assertions dures
    if (r.expect === 'find' || r.expect === 'neutral') {
      await test(`${r.cat} ${r.token}→${r.target} trouvé`, async () => {
        assert(ids.length > 0, `aucun résultat (self=${self.toFixed(3)})`);
        assert(found, `résultats ne contiennent pas "${r.target}"`);
      });
    } else { // limit : miss attendu (borne documentée)
      await test(`${r.cat} ${r.token}→${r.target} = limite documentée (miss)`, async () => {
        assert(!found, `attendu MISS mais trouvé — le seuil capte désormais ce cas (self=${self.toFixed(3)})`);
      });
    }
  }

  // ── C4 — Faux positifs : une marque correcte ne doit pas en ramener une autre ─
  console.log('\n─── C4 faux positifs (confusions à éviter) ───');
  const fpProbes: [string, string[]][] = [
    ['bosh',  ['mann', 'febi', 'meyle', 'textar']],
    ['meyle', ['mann', 'febi', 'mahle', 'bosch']],
    ['febi',  ['textar', 'bosch', 'mann']],
    ['textar',['bosch', 'febi', 'trw']],
  ];
  for (const [tok, forbidden] of fpProbes) {
    await test(`C4 "${tok}" ne confond aucune autre marque`, async () => {
      const titles = await titlesFor(await fuzzyTitleSearch([tok]));
      const bad = titles.filter(t => forbidden.some(f => t.includes(f) && !t.includes(tok)));
      assert(bad.length === 0, `confusion: ${bad.slice(0, 2).join(' | ')}`);
    });
  }

  // ── C5 — multi-mots, faute sur un seul terme (AND par token) ──────────────────
  console.log('─── C5 multi-mots, faute sur 1 terme ───');
  const multi: [string, string[]][] = [
    ['filtre huile boshc',   ['filtre', 'huile', 'bosch']],
    ['filtre carburant mann',['filtre', 'carburant', 'mann']],
    ['plaquete frein textar', ['plaquette', 'frein', 'textar']],
  ];
  for (const [q, mustContain] of multi) {
    await test(`C5 "${q}" → titre couvre ${mustContain.join('+')}`, async () => {
      const toks = fuzzyTokens(q);
      const ids  = await fuzzyTitleSearch(toks);
      const titles = await titlesFor(ids);
      assert(ids.length > 0, `aucun résultat (tokens=${JSON.stringify(toks)})`);
      const ok = titles.some(t => mustContain.every(w => t.includes(w)));
      assert(ok, `aucun titre ne couvre tous les termes ${mustContain.join('+')}`);
    });
  }

  // ── C7 — volume borné (pas d'explosion sur marques très présentes) ────────────
  console.log('─── C7 volume borné ───');
  await test('C7 "feby" (FEBI ~241 en titre) reste borné (< 350)', async () => {
    const n = (await fuzzyTitleSearch(['feby'])).length;
    assert(n <= 350, `volume ${n} trop élevé`);
  });
  await test('C7 "magneti" (1177 en crossCode, ~0 en titre) NE génère PAS un gros volume', async () => {
    // le flou opère sur title : une marque uniquement présente en crossCode ne doit pas exploser
    const n = (await fuzzyTitleSearch(['magneti'])).length;
    assert(n < 50, `volume titre ${n} inattendu pour une marque crossCode-only`);
  });

  // ── Éligibilité (garde longueur / OEM) ────────────────────────────────────────
  console.log('─── Garde éligibilité ───');
  await test('Réf OEM "A6510903152" → inéligible', async () => { assert(fuzzyTokens('A6510903152').length === 0, 'doit être vide'); });
  await test('Réf OEM "651 090 31 52" → inéligible', async () => { assert(fuzzyTokens('651 090 31 52').length === 0, 'doit être vide'); });
  await test('Marque courte "trw" (3 lettres) → inéligible (anti-bruit)', async () => { assert(fuzzyTokens('trw').length === 0, 'doit être vide'); });
  await test('Token "fil" (3 lettres) → inéligible', async () => { assert(fuzzyTokens('fil').length === 0, 'doit être vide'); });
  await test('Token inexistant "zzzzql" → 0 résultat', async () => { assert((await fuzzyTitleSearch(['zzzzql'])).length === 0, 'doit être 0'); });

  console.log(`\n${'═'.repeat(60)}`);
  console.log(`PASS: ${passed}   FAIL: ${failed}   TOTAL: ${passed + failed}`);
  if (fails.length) { console.log('\nÉCHECS / FAUX POSITIFS :'); for (const f of fails) console.log(`  ❌ ${f}`); }
  console.log('═'.repeat(60));
  await prisma.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}
main();
