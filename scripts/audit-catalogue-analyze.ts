/**
 * Audit catalogue final — ANALYSE de docs/.audit-axe14.json (aucun appel réseau).
 * AXE 1 : pour chaque catégorie, famille dominante des genericArticleDescriptions ;
 *         flag d'un produit si sa famille ≠ dominante de SA catégorie ET = dominante
 *         d'une AUTRE catégorie (→ il a un meilleur foyer). Preuve = description réelle.
 * AXE 4 : produits jamais affichables (article inconnu de TecDoc + pas de crossCode).
 * Usage : npx tsx scripts/audit-catalogue-analyze.ts
 */
import { readFileSync } from 'fs';
import { normalizeWords, FR_STOPWORDS } from '../lib/category-match';

interface Row { id: number; sku: string | null; code: string | null; title: string; slug: string; hasCrossCode: boolean; queried: string; total: number; descs: string[]; mfr: string; netErr: boolean }

// Famille = 1er mot significatif (≥4 lettres, hors stop-words) de la description.
function family(desc: string): string {
  for (const w of normalizeWords(desc)) if (w.length >= 4 && !FR_STOPWORDS.has(w)) return w;
  return '';
}
function catWords(slug: string): Set<string> {
  return new Set(normalizeWords(slug.replace(/-/g, ' ')).filter(w => w.length >= 4 && !FR_STOPWORDS.has(w)));
}

const data = JSON.parse(readFileSync('docs/.audit-axe14.json', 'utf8')) as { rows: Row[] };
const rows = data.rows;
console.log(`Lignes : ${rows.length} | erreurs réseau : ${rows.filter(r => r.netErr).length}\n`);

// IMPORTANT : searchType=0 sur un n° d'article renvoie souvent PLUSIEURS articles de
// fabricants différents partageant ce numéro → descs contient des types parasites. Donc on
// teste l'ENSEMBLE des familles de TOUTES les descriptions : un produit est conforme dès
// qu'AU MOINS UNE description colle à sa catégorie (l'article du bon fabricant existe).
const famsOf = new Map<number, Set<string>>();
for (const r of rows) famsOf.set(r.id, new Set(r.descs.map(family).filter(Boolean)));

// Famille dominante par catégorie : mode des familles (toutes descriptions confondues),
// restreint aux familles cohérentes avec le nom de la catégorie quand c'est possible.
const byCat = new Map<string, Row[]>();
for (const r of rows) { const a = byCat.get(r.slug) ?? []; a.push(r); byCat.set(r.slug, a); }
const domFamily = new Map<string, string>();
for (const [slug, rs] of byCat) {
  const cw = catWords(slug);
  const h = new Map<string, number>();
  for (const r of rs) for (const f of famsOf.get(r.id)!) h.set(f, (h.get(f) ?? 0) + 1);
  // priorité aux familles présentes dans le nom de catégorie ; sinon mode brut.
  let best = '', bestN = -1;
  for (const [f, n] of h) { const score = n + (cw.has(f) ? 10000 : 0); if (score > bestN) { best = f; bestN = score; } }
  if (best) domFamily.set(slug, best);
}
const famToCat = new Map<string, string[]>();
for (const [slug, f] of domFamily) { const a = famToCat.get(f) ?? []; a.push(slug); famToCat.set(f, a); }

// ── AXE 1 : anomalies — flag SEULEMENT si AUCUNE description ne colle à la catégorie ──
console.log('═══ AXE 1 — PRODUITS POTENTIELLEMENT MAL CATÉGORISÉS ═══');
const anomalies: Array<{ r: Row; fams: string[]; suggest: string[] }> = [];
for (const r of rows) {
  if (r.total === 0) continue;
  const fams = famsOf.get(r.id)!;
  if (fams.size === 0) continue;
  const cw = catWords(r.slug);
  const dom = domFamily.get(r.slug);
  // conforme si une famille du produit ∈ mots de la catégorie OU = famille dominante de la catégorie
  let conforme = false;
  for (const f of fams) if (cw.has(f) || f === dom) { conforme = true; break; }
  if (conforme) continue;
  // meilleur foyer : catégorie dont la famille dominante ∈ familles du produit
  const homes = [...new Set([...fams].flatMap(f => (famToCat.get(f) ?? [])))].filter(s => s !== r.slug);
  if (homes.length === 0) continue; // pas de foyer net → bruit, on ne signale pas
  anomalies.push({ r, fams: [...fams], suggest: homes });
}
console.log(`Candidats : ${anomalies.length}`);
for (const a of anomalies.sort((x, y) => x.r.slug.localeCompare(y.r.slug))) {
  console.log(`  ⚠ #${a.r.id} ${a.r.sku ?? a.r.code} "${a.r.title.slice(0, 44)}" [${a.r.slug}]`);
  console.log(`     desc TecDoc: [${a.r.descs.join(' / ')}] → foyer suggéré: ${a.suggest.join(', ')}`);
}

// ── AXE 4 : invisibles TecDoc ──
console.log('\n═══ AXE 4 — PRODUITS INVISIBLES EN NAVIGATION VÉHICULE ═══');
const internal = rows.filter(r => r.queried === '(SKU interne)');
const realZero = rows.filter(r => r.queried !== '(SKU interne)' && r.total === 0 && !r.netErr);
// Invisible CERTAIN = aucune réf exploitable : article inconnu/interne ET pas de crossCode.
const invisibleCertain = rows.filter(r => (r.queried === '(SKU interne)' || (r.total === 0 && !r.netErr)) && !r.hasCrossCode);
// Article inconnu MAIS crossCode présent → peut matcher via OE crossCode (probablement affichable).
const unknownButCross = rows.filter(r => (r.queried === '(SKU interne)' || (r.total === 0 && !r.netErr)) && r.hasCrossCode);
console.log(`SKU interne (non interrogés) : ${internal.length} | article réel introuvable (total=0) : ${realZero.length}`);
console.log(`→ INVISIBLES CERTAINS (article inconnu TecDoc ET crossCode vide) : ${invisibleCertain.length}`);
const invByCat = new Map<string, number>();
for (const r of invisibleCertain) invByCat.set(r.slug, (invByCat.get(r.slug) ?? 0) + 1);
console.log(`   par catégorie : ${[...invByCat.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s}=${n}`).join(', ')}`);
console.log(`→ article inconnu MAIS crossCode présent (affichable via OE crossCode) : ${unknownButCross.length}`);

// Échantillon d'invisibles certains pour le rapport.
console.log('\n   Échantillon invisibles certains (max 25) :');
for (const r of invisibleCertain.slice(0, 25)) console.log(`     #${r.id} ${r.sku ?? r.code} "${r.title.slice(0, 44)}" [${r.slug}]`);

// Export synthèse pour le doc.
const summary = {
  axe1Anomalies: anomalies.map(a => ({ id: a.r.id, ref: a.r.sku ?? a.r.code, title: a.r.title, cat: a.r.slug, descs: a.r.descs, families: a.fams, suggest: a.suggest })),
  axe4: { internal: internal.length, realZero: realZero.length, invisibleCertain: invisibleCertain.length, unknownButCross: unknownButCross.length, byCat: [...invByCat.entries()] },
};
require('fs').writeFileSync('docs/.audit-analysis.json', JSON.stringify(summary, null, 2));
console.log('\n✓ Synthèse → docs/.audit-analysis.json');
