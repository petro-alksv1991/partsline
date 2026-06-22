/**
 * Tests — recherche combinée sémantique (P3) : keyword → categoryId.
 * Nécessite la DB (lexique catégories). Usage :
 *   DATABASE_URL=postgresql://partsline:partsline@localhost:5432/partsline npx tsx scripts/unit-search-semantic.ts
 *
 * Couvre :
 *   A) détection catégorie (doit mapper)            C) intégration / priorité littérale (DB)
 *   B) non-détection (ne doit PAS mapper)           D) AND brand+catégorie, 0-résultat légitime
 */

import { prisma } from '../lib/prisma';
import { loadCategoryLexicon, matchCategory, normalizeWords, type CategoryEntry } from '../lib/category-match';
import { loadBrandSet, parseQuery } from '../lib/search-parser';

let passed = 0, failed = 0;
const fails: string[] = [];
async function test(name: string, fn: () => Promise<void> | void) {
  try { await fn(); passed++; console.log(`  ✅ ${name}`); }
  catch (e) { failed++; const m = e instanceof Error ? e.message : String(e); fails.push(`${name} — ${m}`); console.log(`  ❌ ${name} — ${m}`); }
}
function assert(c: boolean, m: string) { if (!c) throw new Error(m); }

async function main() {
  const lexicon = await loadCategoryLexicon();
  const brandSet = await loadBrandSet();
  const bySlug = new Map(lexicon.map(c => [c.slug, c] as [string, CategoryEntry]));

  // helper : matche puis vérifie le slug attendu
  const expectSlug = (query: string, slug: string) => () => {
    const parsed = parseQuery(query, brandSet);
    const m = matchCategory(parsed.keywords.length ? parsed.keywords : query.split(/\s+/), lexicon);
    assert(m !== null, `aucune catégorie détectée (keywords=${JSON.stringify(parsed.keywords)})`);
    assert(m!.slug === slug, `slug=${m!.slug} attendu=${slug} (score=${m!.score})`);
  };
  // pour mots génériques : la catégorie au plus fort rappel peut être un sous-type
  // pertinent (ex. "embrayage" → "Émetteur d'embrayage") — on vérifie la pertinence.
  const expectSlugContains = (query: string, frag: string) => () => {
    const parsed = parseQuery(query, brandSet);
    const m = matchCategory(parsed.keywords.length ? parsed.keywords : query.split(/\s+/), lexicon);
    assert(m !== null, `aucune catégorie détectée`);
    assert(m!.slug.includes(frag), `slug=${m!.slug} ne contient pas "${frag}"`);
  };
  const expectNone = (query: string) => () => {
    const parsed = parseQuery(query, brandSet);
    const m = matchCategory(parsed.keywords.length ? parsed.keywords : query.split(/\s+/), lexicon);
    assert(m === null, `catégorie détectée à tort: ${m?.slug} (score=${m?.score})`);
  };

  console.log('\n─── A) Détection catégorie (doit mapper) ───');
  await test('A1 "freinage"',                  expectSlug('freinage', 'freinage'));
  await test('A2 "filtration"',                expectSlug('filtration', 'filtration'));
  await test('A3 "amortisseur"',               expectSlug('amortisseur', 'amortisseur'));
  await test('A4 "suspension"',                expectSlug('suspension', 'suspension'));
  await test('A5 "climatisation"',             expectSlug('climatisation', 'climatisation'));
  await test('A6 "alternateur"',               expectSlug('alternateur', 'alternateur'));
  await test('A7 "batterie"',                  expectSlug('batterie', 'batterie'));
  await test('A8 "plaquettes avant"',          expectSlug('plaquettes avant', 'plaquettes-de-frein'));
  await test('A9 "disque frein"',              expectSlug('disque frein', 'disques-de-frein'));
  await test('A10 "filtre carburant"',         expectSlug('filtre carburant', 'filtres-carburant'));
  await test('A11 "filtre huile"',             expectSlug('filtre huile', 'filtres-huiles'));
  await test('A12 "roulement roue"',           expectSlug('roulement roue', 'roulement-de-roue-et-moyeu-de-roue'));
  await test('A13 "demarreur" (nom accentué)', expectSlug('demarreur', 'dmarreur'));
  await test('A14 "cardan" (synonyme)',        expectSlug('cardan', 'cardan'));
  await test('A15 "intercooler" (synonyme)',   expectSlug('intercooler', 'intercooler'));
  await test('A16 brand+cat "bosch freinage" → freinage', expectSlug('bosch freinage', 'freinage'));
  await test('A17 brand+cat "mann filtre carburant" → filtres-carburant', expectSlug('mann filtre carburant', 'filtres-carburant'));
  await test('A18 ordre inversé "filtre carburant mann" → filtres-carburant', expectSlug('filtre carburant mann', 'filtres-carburant'));
  await test('A19 "embrayage" (mot parent générique) → famille complète parent+enfants', expectSlug('embrayage', 'embrayage-bote-de-vitesse'));
  await test('A19b "emetteur embrayage" (sous-type précis) → cible le sous-type', expectSlug('emetteur embrayage', 'metteur-dembrayage'));
  await test('A20 "courroie distribution"',    expectSlug('courroie distribution', 'courroie-de-distribution'));
  await test('A21 "direction"',                expectSlug('direction', 'direction1'));
  await test('A22 "filtre habitacle"',         expectSlugContains('filtre habitacle', 'habitacle'));
  await test('A23 "filtre air"',               expectSlug('filtre air', 'filtres-air'));

  console.log('\n─── B) Non-détection (ne doit PAS mapper) ───');
  await test('B1 marque seule "bosch"',        expectNone('bosch'));
  await test('B2 charabia "xyzabc"',           expectNone('xyzabc'));
  await test('B3 mot hors-domaine "voiture"',  expectNone('voiture'));
  await test('B4 position seule "avant"',      expectNone('avant'));
  await test('B5 mot court "kit"',             expectNone('kit'));
  await test('B6 réf OEM "A6510903152"',       expectNone('A6510903152'));
  await test('B7 mot commercial "garantie"',   expectNone('garantie'));
  await test('B8 mot commercial "neuf"',       expectNone('neuf'));
  await test('B9 charabia long "qwerty"',      expectNone('qwerty'));

  console.log('\n─── C) Intégration / priorité littérale (DB) ───');
  await test('C1 "freinage" → categoryIds inclut parent + enfants', async () => {
    const m = matchCategory(['freinage'], lexicon)!;
    const parent = bySlug.get('freinage')!;
    assert(m.categoryIds[0] === parent.id, 'parent en tête');
    assert(m.categoryIds.length === 1 + parent.childIds.length, `attendu ${1 + parent.childIds.length} ids, obtenu ${m.categoryIds.length}`);
  });
  await test('C2 priorité littérale : "plaquette" couvert par des titres existants', async () => {
    // si des titres contiennent littéralement "plaquette", le littéral couvre → sémantique inutile
    const m = matchCategory(['plaquette'], lexicon)!;
    const litCount = await prisma.product.count({ where: { title: { contains: 'plaquette', mode: 'insensitive' }, isActive: true } });
    assert(litCount > 0, 'titres littéraux attendus');
    // simulation du garde literalCoversCategory sur un échantillon
    const sample = await prisma.product.findMany({ where: { title: { contains: 'plaquette', mode: 'insensitive' } }, select: { title: true }, take: 5 });
    const covers = sample.some(r => { const tw = new Set(normalizeWords(r.title)); return m.matchedWords.every(w => tw.has(w)); });
    assert(covers, 'le littéral doit couvrir la catégorie → sémantique ne se déclencherait pas');
  });
  await test('C3 valeur ajoutée : produits catégorie SANS le mot-catégorie dans le titre', async () => {
    // "freinage" : la catégorie a des produits dont le titre ne contient pas "freinage"
    const m = matchCategory(['freinage'], lexicon)!;
    const inCat = await prisma.product.count({ where: { categoryId: { in: m.categoryIds }, isActive: true } });
    const withWord = await prisma.product.count({ where: { categoryId: { in: m.categoryIds }, title: { contains: 'freinage', mode: 'insensitive' }, isActive: true } });
    assert(inCat > 0, 'catégorie non vide');
    assert(withWord < inCat, `le sémantique apporte une valeur: ${inCat - withWord} produits sans "freinage" dans le titre`);
    console.log(`     → ${inCat} produits en catégorie, dont ${inCat - withWord} sans "freinage" littéral`);
  });

  console.log('\n─── D) AND brand+catégorie / 0-résultat légitime ───');
  await test('D1 "mann filtre carburant" : AND brand+cat renvoie des produits MANN en filtre carburant', async () => {
    const parsed = parseQuery('mann filtre carburant', brandSet);
    const m = matchCategory(parsed.keywords, lexicon)!;
    const rows = await prisma.product.findMany({
      where: { isActive: true, AND: [{ categoryId: { in: m.categoryIds } }, { title: { contains: parsed.brand ?? 'MANN', mode: 'insensitive' } }] },
      select: { title: true }, take: 10,
    });
    assert(rows.length > 0, 'aucun produit MANN en filtres-carburant');
    assert(rows.every(r => /mann/i.test(r.title)), 'tous doivent être MANN');
  });
  await test('D2 0-résultat légitime : catégorie réelle + marque inexistante → 0 propre (pas de bruit)', async () => {
    const m = matchCategory(['freinage'], lexicon)!;
    const rows = await prisma.product.findMany({
      where: { isActive: true, AND: [{ categoryId: { in: m.categoryIds } }, { title: { contains: 'MARQUEZZZINEXISTANTE', mode: 'insensitive' } }] },
      select: { id: true },
    });
    assert(rows.length === 0, `attendu 0, obtenu ${rows.length}`);
  });

  console.log(`\n${'═'.repeat(56)}`);
  console.log(`PASS: ${passed}   FAIL: ${failed}   TOTAL: ${passed + failed}`);
  if (fails.length) { console.log('\nÉCHECS :'); for (const f of fails) console.log(`  ❌ ${f}`); }
  console.log('═'.repeat(56));
  await prisma.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}
main();
