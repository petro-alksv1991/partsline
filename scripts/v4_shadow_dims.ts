/**
 * SHADOW — gate dimensionnel alimenté par NOS PROPRES fiches (lib/matching/dimension-extract).
 *
 * Question mesurée : si l'on masquait un produit AFFICHÉ dont les cotes locales sont en mismatch DUR
 * avec toutes les pièces dont TecDoc atteste le montage sur ce véhicule, combien de faux positifs
 * disparaîtraient — et à quel risque ?
 *
 * Pourquoi ce levier : le gate T2 actuel est en fail-open sur la majorité des proxies Shafer parce que
 * TecDoc n'a pas leurs critères. Nos descriptions, elles, les portent (cf. docs/LIVE_FP_TRIAGE_2026-08-02.md).
 * C'est aussi le SEUL signal capable de départager les 970 SKU à identité effondrée (§1 du même doc) :
 * ces SKU sont indiscernables par identité, mais leurs cotes diffèrent.
 *
 * ─── DOCTRINE (aucune exception) ────────────────────────────────────────────────────────────────
 * • READ-ONLY absolu : zéro écriture DB, zéro override, zéro flag. Produit un rapport, rien d'autre.
 * • ANCRES = pièces dont l'identité PROPRE est liée au véhicule (own ∩ linked) : TecDoc atteste que CET
 *   article précis se monte. Ce sont les seules références de vérité dimensionnelle.
 * • Un produit own-lié n'est JAMAIS candidat au masquage (TecDoc fait autorité sur notre heuristique).
 * • Pas de cotes exploitables, ou pas d'ancre exploitable → fail-open, le produit n'est pas compté.
 * • Masquage compté UNIQUEMENT sur mismatch dur avec TOUTES les ancres (une seule concordance suffit
 *   à sauver le produit).
 * • ≥ MIN_ANCHORS ancres exigées. Règle issue de la simulation sur les relevés du 2026-08-02 : sur
 *   W212/filtre-d-habitacle l'unique ancre (FEBI 29871, H85) est elle-même atypique — avec une seule
 *   ancre, elle condamnait les 4 Shafer du listing, soit 4 faux négatifs créés par le gate lui-même.
 *   Deux ancres minimum ⇒ une référence aberrante isolée ne peut plus faire autorité.
 *
 * Usage :
 *   DATABASE_URL=<prod DO> npx tsx scripts/v4_shadow_dims.ts --coverage-only
 *       → couverture des cotes locales par catégorie. Ne touche PAS TecDoc, ne consomme aucun quota.
 *   DATABASE_URL=<prod DO> npx tsx scripts/v4_shadow_dims.ts --ktypes 119579,115150 --slugs filtres-air,plaquettes-de-frein
 *       → mesure complète (consomme du quota TecDoc : ~1 build de set lié par (véhicule, catégorie)).
 *   Options : --top N (véhicules les plus recherchés), --tol 4 (mm), --out <fichier.md>
 */
import { readFileSync, writeFileSync } from 'node:fs';
for (const ln of readFileSync('.env', 'utf8').split('\n')) {          // .env pour TecDoc ; DATABASE_URL non écrasé
  const m = ln.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)$/);
  if (m && m[1] !== 'DATABASE_URL' && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
import { prisma } from '../lib/prisma';
import { classifyStockV4 } from '../lib/matching/apply';
import { productOwnIdentity, getLinkedLegacyIds, v4PathOf } from '../lib/matching/v4';
import { getEngineIds } from '../lib/matching/engine';
import { resolveNodeIds } from '../lib/category-match';
import { isSensitiveSlug } from '../lib/matching/constructor-groups';
import { genericIdsForSlug } from '../lib/matching/generic-ids';
import { extractDimsFromText, isUsableForGate, localDimsHardMismatch, type LocalDims } from '../lib/matching/dimension-extract';

const arg = (n: string): string | null => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? (process.argv[i + 1] ?? null) : null; };
const has = (n: string): boolean => process.argv.includes(`--${n}`);
const TOL = parseFloat(arg('tol') ?? '4');
const MIN_ANCHORS = parseInt(arg('min-anchors') ?? '2', 10);   // garde anti-FN (cf. en-tête)

type Row = { id: number; sku: string | null; code: string | null; title: string; description: string | null; categoryId: number };

async function loadStock(): Promise<{ rows: Row[]; slugByCat: Map<number, string> }> {
  const [rows, cats] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
      select: { id: true, sku: true, code: true, title: true, description: true, categoryId: true },
    }),
    prisma.category.findMany({ select: { id: true, slug: true } }),
  ]);
  return { rows, slugByCat: new Map(cats.map(c => [c.id, c.slug])) };
}

// ── Mode 1 : couverture seule (aucun appel TecDoc, aucun quota consommé) ────────────────────────
async function coverageOnly(): Promise<void> {
  const { rows, slugByCat } = await loadStock();
  const per = new Map<string, { n: number; usable: number; shafer: number; shaferUsable: number }>();
  for (const p of rows) {
    const slug = slugByCat.get(p.categoryId) ?? '(sans catégorie)';
    const a = per.get(slug) ?? { n: 0, usable: 0, shafer: 0, shaferUsable: 0 };
    const d = extractDimsFromText(p.description);
    const ok = isUsableForGate(d);
    const isShafer = /shafer/i.test(p.title) || v4PathOf({ id: p.id, sku: p.sku, code: p.code, crossCode: null, title: p.title }, slug).path === 'v3_fallback';
    a.n++; if (ok) a.usable++;
    if (isShafer) { a.shafer++; if (ok) a.shaferUsable++; }
    per.set(slug, a);
  }
  const tot = rows.length;
  const totUsable = [...per.values()].reduce((s, a) => s + a.usable, 0);
  console.log(`\n=== COUVERTURE DES COTES LOCALES (${tot} produits en stock) ===`);
  console.log(`Exploitables pour le gate (≥2 cotes) : ${totUsable} (${(100 * totUsable / tot).toFixed(1)} %)\n`);
  console.log('catégorie'.padEnd(42), 'total'.padStart(6), 'cotes OK'.padStart(9), '%'.padStart(6), 'Shafer OK'.padStart(10));
  for (const [slug, a] of [...per].sort((x, y) => y[1].usable - x[1].usable).slice(0, 30)) {
    console.log(slug.slice(0, 42).padEnd(42), String(a.n).padStart(6), String(a.usable).padStart(9),
      `${(100 * a.usable / a.n).toFixed(0)}%`.padStart(6), `${a.shaferUsable}/${a.shafer}`.padStart(10));
  }
  console.log('\n→ Ce taux est le PLAFOND de ce que le gate peut juger. Le reste reste en fail-open (jamais masqué).');
}

// ── Mode 2 : mesure shadow complète ─────────────────────────────────────────────────────────────
interface Hit { kType: number; slug: string; sku: string; dims: string; anchors: string[] }

async function shadow(kTypes: number[], slugs: string[]): Promise<void> {
  const { rows, slugByCat } = await loadStock();
  const byCat = new Map<string, Row[]>();
  for (const p of rows) {
    const s = slugByCat.get(p.categoryId) ?? '';
    if (s) (byCat.get(s) ?? byCat.set(s, []).get(s)!).push(p);
  }
  const dimsOf = new Map<number, LocalDims>();
  for (const p of rows) dimsOf.set(p.id, extractDimsFromText(p.description));

  const hits: Hit[] = [];
  let shown = 0, evaluated = 0, noDims = 0, noAnchor = 0, ownLinkedSkipped = 0;

  for (const kType of kTypes) {
    const engineIds = await getEngineIds(kType).catch(() => [] as number[]);
    const overrides = await prisma.productKtypeOverride.findMany({ where: { kTypeNumber: kType }, select: { productId: true, status: true } });
    const ovMap = new Map(overrides.map(o => [o.productId, o.status]));

    for (const slug of slugs) {
      const group = byCat.get(slug) ?? [];
      if (!group.length) continue;
      const { nodeIds } = await resolveNodeIds(kType, slug).catch(() => ({ nodeIds: [] as number[] }));
      if (!nodeIds.length) continue;

      // Reproduit EXACTEMENT le verdict de la route (mêmes fonctions, mêmes overrides).
      const shaped = group.map(p => ({ id: p.id, sku: p.sku, code: p.code, crossCode: null as string | null, title: p.title }));
      const results = await classifyStockV4(kType, nodeIds, shaped, slug, {
        engineIds, sensitiveOf: () => isSensitiveSlug(slug), genericIdsOf: () => genericIdsForSlug(slug),
      }).catch(() => []);
      const visible = results.filter(r => ovMap.get(r.product.id) !== 'incompatible'
        && (r.decision.compatible || ovMap.get(r.product.id) === 'compatible'));
      if (!visible.length) continue;
      shown += visible.length;

      // ANCRES : produits affichés dont l'identité PROPRE est liée (TecDoc atteste ce montage).
      const ownIds = visible.flatMap(r => productOwnIdentity(r.product));
      const linkedOwn = ownIds.length ? await getLinkedLegacyIds(kType, ownIds, engineIds).catch(() => new Set<number>()) : new Set<number>();
      const isOwnLinked = (pid: number) => {
        const r = visible.find(v => v.product.id === pid);
        return r ? productOwnIdentity(r.product).some(i => linkedOwn.has(i)) : false;
      };
      const anchors = visible
        .filter(r => isOwnLinked(r.product.id))
        .map(r => ({ id: r.product.id, sku: r.product.sku ?? r.product.code ?? '', d: dimsOf.get(r.product.id)! }))
        .filter(a => isUsableForGate(a.d));
      // Fail-open : sans ancrage suffisant, aucune vérité dimensionnelle fiable pour ce (véhicule, catégorie).
      if (anchors.length < MIN_ANCHORS) { noAnchor += visible.length; continue; }

      for (const r of visible) {
        const pid = r.product.id;
        if (isOwnLinked(pid)) { ownLinkedSkipped++; continue; }        // TecDoc fait autorité : intouchable
        const d = dimsOf.get(pid)!;
        if (!isUsableForGate(d)) { noDims++; continue; }               // fail-open
        evaluated++;
        if (anchors.every(a => localDimsHardMismatch(d, a.d, TOL))) {
          hits.push({
            kType, slug, sku: r.product.sku ?? r.product.code ?? String(pid),
            dims: fmt(d), anchors: anchors.slice(0, 3).map(a => `${a.sku}:${fmt(a.d)}`),
          });
        }
      }
    }
  }

  const lines: string[] = [];
  const P = (s: string) => { lines.push(s); console.log(s); };
  P(`\n=== SHADOW GATE DIMENSIONNEL LOCAL — tolérance ±${TOL} mm ===`);
  P(`Véhicules: ${kTypes.length} · Catégories: ${slugs.length}`);
  P(`Affichages actuels          : ${shown}`);
  P(`  dont own-lié (intouchable): ${ownLinkedSkipped}`);
  P(`  sans cotes locales        : ${noDims} (fail-open)`);
  P(`  sans ancre exploitable    : ${noAnchor} (fail-open, catégorie entière)`);
  P(`ÉVALUÉS par le gate         : ${evaluated}`);
  P(`**MASQUÉS (mismatch dur)**  : ${hits.length}` + (evaluated ? ` — ${(100 * hits.length / evaluated).toFixed(1)} % des évalués, ${(100 * hits.length / shown).toFixed(1)} % des affichages` : ''));
  P('');
  const byCatHits = new Map<string, number>();
  for (const h of hits) byCatHits.set(h.slug, (byCatHits.get(h.slug) ?? 0) + 1);
  P('| catégorie | masqués |');
  P('|---|--:|');
  for (const [s, n] of [...byCatHits].sort((a, b) => b[1] - a[1])) P(`| ${s} | ${n} |`);
  P('');
  P('## Échantillon (à faire valider par Andrij AVANT tout apply)');
  P('| kType | catégorie | réf | cotes | ancres attestées TecDoc |');
  P('|---|---|---|---|---|');
  for (const h of hits.slice(0, 40)) P(`| ${h.kType} | ${h.slug} | ${h.sku} | ${h.dims} | ${h.anchors.join(' · ')} |`);

  const out = arg('out');
  if (out) { writeFileSync(out, lines.join('\n')); console.log(`\n→ ${out}`); }
  console.log('\nAucune écriture DB. Aucun override. Aucun flag. Diagnostic uniquement.');
}

const fmt = (d: LocalDims): string => {
  const p = [d.l != null ? `L${d.l}` : '', d.w != null ? `l${d.w}` : '', d.h != null ? `H${d.h}` : '',
             d.od != null ? `Ø${d.od}` : '', d.id != null ? `ø${d.id}` : '', d.axle ?? ''].filter(Boolean);
  return p.join('×') || '—';
};

(async () => {
  if (has('coverage-only')) { await coverageOnly(); await prisma.$disconnect(); return; }
  const kTypes = (arg('ktypes') ?? '').split(',').map(s => parseInt(s, 10)).filter(Number.isFinite);
  if (!kTypes.length) {
    const top = parseInt(arg('top') ?? '0', 10);
    if (top > 0) {
      const r = await prisma.$queryRawUnsafe<Array<{ kt: number }>>(
        `SELECT "kTypeNumber" AS kt FROM "VehicleLookupCache" GROUP BY "kTypeNumber" ORDER BY sum(lookups) DESC LIMIT ${top}`);
      kTypes.push(...r.map(x => Number(x.kt)));
    }
  }
  const slugs = (arg('slugs') ?? 'filtres-air,filtre-d-habitacle,filtres-huiles,filtres-carburant,plaquettes-de-frein,disques-de-frein')
    .split(',').map(s => s.trim()).filter(Boolean);
  if (!kTypes.length) { console.error('Préciser --ktypes 1,2 ou --top N (ou --coverage-only).'); process.exit(2); }
  await shadow(kTypes, slugs);
  await prisma.$disconnect();
})().catch(e => { console.error('ERR', e); process.exit(1); });
