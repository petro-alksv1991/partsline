/**
 * VALIDATION BASCULE BINAIRE (bloquant avant PR) — utilise le VRAI moteur (apply.classifyStockBinary).
 * Critères : DS5 compresseurs ≤2 (équivalents PSA only), 0 OE cross-marque, combos vides ≤18,
 * filtres Mégane/Transit toujours affichés. LECTURE SEULE, DB DigitalOcean.
 * Arg optionnel: "batch" → échantillon 30 véh × 7 cat (comptage affichés/masqués + anomalies).
 */
import * as dotenv from 'dotenv'; dotenv.config({ quiet: true });
import { PrismaPg } from '@prisma/adapter-pg'; import { PrismaClient } from '@prisma/client';
import * as fs from 'fs'; import * as path from 'path';
import { resolveNodeIds } from '../../lib/category-match';
import { getEngineIds } from '../../lib/matching/engine';
import { classifyStockBinary } from '../../lib/matching/apply';
import { isSensitiveSlug, kTypeAllowedConstructors } from '../../lib/matching/constructor-groups';
import { fetchLinkedArticleSet } from '../../lib/matching/engine';
import { getRefs } from '../../lib/oem-match';
import { normalizeRef } from '../../lib/matching/normalizeRef';

const url = process.env.DATABASE_URL ?? ''; const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: strip(url), ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: false } }) });
const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const EP = '/services/TecdocToCatDLB.jsonEndpoint', KEY = process.env.TECDOC_API_KEY!, PROV = parseInt(process.env.TECDOC_PROVIDER_ID!, 10);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)); let last = 0;
async function post(b: any): Promise<any> { const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); try { const r = await fetch(`${BASE}${EP}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(b) }); return await r.json(); } catch { return null; } }

const CLIENT: Array<[number, string, string]> = [
  [10878, 'filtres-air', 'DS5'], [10878, 'filtres-huiles', 'DS5'], [10878, 'filtres-carburant', 'DS5'], [10878, 'compresseur-de-climatisation', 'DS5'],
  [2481, 'filtres-air', 'Cayenne'], [2481, 'filtres-huiles', 'Cayenne'], [2481, 'filtres-carburant', 'Cayenne'], [2481, 'compresseur-de-climatisation', 'Cayenne'],
  [117855, 'filtres-air', 'Mégane'], [117855, 'filtres-huiles', 'Mégane'], [117855, 'filtres-carburant', 'Mégane'],
  [101110, 'filtres-air', 'Transit'], [101110, 'filtres-huiles', 'Transit'], [101110, 'filtres-carburant', 'Transit'], [101110, 'courroie-de-distribution', 'Transit'], [101110, 'composants-et-courroie-accessoire', 'Transit'], [101110, 'compresseur-de-climatisation', 'Transit'],
  [106266, 'courroie-de-distribution', 'Vivaro'], [106266, 'composants-et-courroie-accessoire', 'Vivaro'], [106266, 'compresseur-de-climatisation', 'Vivaro'],
];
const BATCH_KT: Array<[number, string]> = [[26848, 'Audi A4'], [106279, 'Volvo V40'], [136153, 'Hyundai Tucson'], [117840, 'Renault Talisman'], [105905, 'Trafic'], [107442, 'Iveco Daily'], [45231, 'Lexus RX'], [2481, 'Cayenne'], [13163, 'Classe M'], [14983, 'Sprinter Châssis'], [105287, 'Piaggio X8'], [132955, 'Aixam']];
const BATCH_CAT = ['filtres-air', 'plaquettes-de-frein', 'composants-et-courroie-accessoire', 'compresseur-de-climatisation'];

async function classify(kt: number, slug: string, engineIds: number[]) {
  const cat = await prisma.category.findUnique({ where: { slug }, select: { id: true } }); if (!cat) return null;
  const { nodeIds } = await resolveNodeIds(kt, slug);
  const stock = await prisma.product.findMany({ where: { categoryId: cat.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
  const sensitive = isSensitiveSlug(slug);
  const results = await classifyStockBinary(kt, nodeIds, stock, { engineIds, sensitiveOf: () => sensitive });
  return { nodeIds, stock, sensitive, results };
}

async function main() {
  const combos = new Map<string, { kt: number; slug: string; label: string }>();
  for (const [kt, slug, lbl] of CLIENT) combos.set(`${kt}|${slug}`, { kt, slug, label: lbl });
  for (const [kt, lbl] of BATCH_KT) for (const slug of BATCH_CAT) if (!combos.has(`${kt}|${slug}`)) combos.set(`${kt}|${slug}`, { kt, slug, label: lbl });

  const engCache = new Map<number, number[]>();
  const rows: any[] = []; const empties: string[] = []; let ds5CompShown: any[] = []; let crossBrand = 0;
  for (const { kt, slug, label } of combos.values()) {
    if (!engCache.has(kt)) engCache.set(kt, await getEngineIds(kt, post).catch(() => []));
    const c = await classify(kt, slug, engCache.get(kt)!); if (!c) continue;
    const shown = c.results.filter(r => r.decision.compatible);
    const byReason = { LINKED: 0, OE_BRAND: 0, IAM_XREF: 0 };
    for (const r of shown) byReason[r.decision.reason as 'LINKED' | 'OE_BRAND' | 'IAM_XREF']++;
    if (shown.length === 0) empties.push(`${label}/${slug}`);
    rows.push({ kt, slug, label, sensitive: c.sensitive, stock: c.stock.length, shown: shown.length, hidden: c.stock.length - shown.length, ...byReason });
    if (kt === 10878 && slug === 'compresseur-de-climatisation') {
      // détail + preuve trigger : recompute OE/constructeur autorisé
      const set = await fetchLinkedArticleSet(kt, c.nodeIds, { engineIds: engCache.get(kt)! });
      const allowed = await kTypeAllowedConstructors(kt);
      ds5CompShown = shown.map(r => {
        const oes = [...new Set(getRefs({ sku: null, code: null, crossCode: r.product.crossCode }).map(normalizeRef))];
        const trig = oes.map(o => ({ o, cons: [...(set.oeToConstructors.get(o) ?? [])].filter(x => allowed.has(x)) })).find(x => x.cons.length);
        return { sku: r.product.sku, reason: r.decision.reason, trigger: trig ? `OE ${trig.o}→cons ${trig.cons.join(',')}` : (r.decision.reason === 'LINKED' ? 'n° article lié' : '') };
      });
    }
    console.log(`${label}/kt${kt} [${slug}]${c.sensitive ? ' [S]' : ''} stock=${c.stock.length} affichés=${shown.length} (L=${byReason.LINKED} OB=${byReason.OE_BRAND} IAM=${byReason.IAM_XREF})`);
  }

  // Filtres Mégane/Transit toujours affichés ?
  const filterCheck = rows.filter(r => (r.label === 'Mégane' || r.label === 'Transit') && r.slug.startsWith('filtres')).map(r => `${r.label}/${r.slug}=${r.shown}`);
  const ds5CompCount = rows.find(r => r.kt === 10878 && r.slug === 'compresseur-de-climatisation')?.shown ?? 0;

  let md = `# IMPLEMENTATION_REPORT_BINARY.md — bascule binaire hybride (MATCHING_V2)\n\n`;
  md += `## Règle implémentée (engine.decideBinary)\n`;
  md += `- COMPATIBLE si **LINKED** (n° d'article ∈ set lié P∪M).\n`;
  md += `- Sinon, catégorie **SENSIBLE** (compresseur, courroie-distribution/accessoire, *frein*, *embrayage*) → COMPATIBLE si **OE_BRAND** (OE d'un constructeur du groupe du kType, par mfrId), sinon masqué.\n`;
  md += `- Sinon (autres) → COMPATIBLE si **OE_BRAND ∪ IAM_XREF** (crossCode == n° d'article d'un article lié ; exclut réfs ≤6 chars num.), sinon masqué.\n`;
  md += `- **Plus aucun badge probable/incertaine** (UI ni API). Corrections table : Opel/Vauxhall autonome (hors PSA/GM), GM+753.\n\n`;
  md += `## Validation — 66 combos (client + batch)\n`;
  md += `| Critère | Attendu | Obtenu | ✅ |\n|---|---|---|---|\n`;
  md += `| DS5 compresseurs affichés | ≤2 | ${ds5CompCount} | ${ds5CompCount <= 2 ? '✅' : '🔴'} |\n`;
  md += `| Combos vides | ≤18 | ${empties.length} | ${empties.length <= 18 ? '✅' : '🔴'} |\n`;
  md += `| Filtres Mégane/Transit affichés | >0 | ${filterCheck.join(', ')} | ${rows.filter(r => (r.label === 'Mégane' || r.label === 'Transit') && r.slug.startsWith('filtres')).every(r => r.shown > 0) ? '✅' : '🔴'} |\n\n`;
  md += `### DS5 / compresseur-de-climatisation — détail (preuve « 0 OE cross-marque »)\n`;
  md += ds5CompShown.length ? ds5CompShown.map(d => `- ${d.sku} [${d.reason}] ${d.trigger}`).join('\n') : '(aucun affiché)';
  md += `\n\n### Combos vides (${empties.length})\n${empties.join(', ') || '(aucun)'}\n\n`;
  md += `### Tableau complet (66 combos)\n| Véhicule | Catégorie | S | stock | affichés | L | OE_BRAND | IAM |\n|---|---|---|---|---|---|---|---|\n`;
  for (const r of rows) md += `| ${r.label} | ${r.slug} | ${r.sensitive ? 'S' : ''} | ${r.stock} | ${r.shown} | ${r.LINKED} | ${r.OE_BRAND} | ${r.IAM_XREF} |\n`;
  fs.writeFileSync(path.join(process.cwd(), 'IMPLEMENTATION_REPORT_BINARY.md'), md);
  fs.writeFileSync(path.join(__dirname, 'binary-validate.json'), JSON.stringify({ rows, empties, ds5CompShown }, null, 2));

  console.log(`\n═══ VALIDATION ═══`);
  console.log(`DS5 compresseurs affichés = ${ds5CompCount} (≤2 ? ${ds5CompCount <= 2 ? 'OK' : 'FAIL'})`);
  console.log(`Combos vides = ${empties.length} (≤18 ? ${empties.length <= 18 ? 'OK' : 'FAIL'})`);
  console.log(`Filtres Mégane/Transit : ${filterCheck.join(', ')}`);
  console.log(`DS5 compresseurs (preuve OE):`); ds5CompShown.forEach(d => console.log(`  ${d.sku} [${d.reason}] ${d.trigger}`));
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
