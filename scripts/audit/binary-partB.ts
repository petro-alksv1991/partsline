/**
 * BINARY_REPORT — PARTIE B : comparatif règles binaires R0/R1/R2 (lecture seule).
 *   R0 = LINKED (n° d'article ∈ set lié P∪M)
 *   R1 = R0 ∪ OE_BRAND (≥1 crossCode OE dont le constructeur ∈ groupe du kType, par mfrId)
 *   R2 = R1 ∪ IAM_XREF (crossCode == articleNumber d'un article du set lié ; exclut réfs ≤6 chars purement num.)
 * Groupes constructeur résolus par mfrId depuis getMakes. Sortie : binary-B.md + binary-B.json.
 */
import * as dotenv from 'dotenv'; dotenv.config({ quiet: true });
import { PrismaPg } from '@prisma/adapter-pg'; import { PrismaClient } from '@prisma/client';
import * as fs from 'fs'; import * as path from 'path';
import { resolveNodeIds } from '../../lib/category-match';
import { getRefs } from '../../lib/oem-match';
import { normalizeRef } from '../../lib/matching/normalizeRef';
import { getMakes } from '../../lib/tecdoc';
import { getEngineIds } from '../../lib/matching/engine';

const url = process.env.DATABASE_URL ?? ''; const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: strip(url), ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: false } }) });
const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const EP = '/services/TecdocToCatDLB.jsonEndpoint', KEY = process.env.TECDOC_API_KEY!, PROV = parseInt(process.env.TECDOC_PROVIDER_ID!, 10);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)); let last = 0;
async function post(b: any): Promise<any> { const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); try { const r = await fetch(`${BASE}${EP}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(b) }); return await r.json(); } catch { return null; } }
const bArt = (id: number, t: string, n: number[], pg: number) => ({ getArticles: { articleCountry: 'FR', provider: PROV, lang: 'fr', perPage: 1000, page: pg, includeOEMNumbers: true, linkageTargetId: id, linkageTargetType: t, ...(n.length ? { assemblyGroupNodeIds: n } : {}) } });
async function fetchAll(id: number, t: string, n: number[]) { const a: any[] = []; let pg = 1, mx = 1; do { const j = await post(bArt(id, t, n, pg)); a.push(...(j?.articles ?? [])); mx = j?.maxAllowedPage ?? 1; if (a.length >= 5000) break; pg++; } while (pg <= mx); return a; }
async function linkage(art: string, kt: number): Promise<number> { if (!art) return -1; const j = await post({ getArticles: { articleCountry: 'FR', provider: PROV, lang: 'fr', perPage: 3, page: 1, searchQuery: art, searchType: 0, searchMatchType: 'exact', linkageTargetId: kt, linkageTargetType: 'P' } }); return j?.totalMatchingArticles ?? -1; }
const kMfrCache = new Map<number, number>();
async function kMfr(kt: number): Promise<number> { if (kMfrCache.has(kt)) return kMfrCache.get(kt)!; const j = await post({ getLinkageTargets: { linkageTargetCountry: 'fr', lang: 'fr', provider: PROV, linkageTargetIds: { type: 'P', id: kt }, perPage: 1, page: 1 } }); const id = j?.linkageTargets?.[0]?.mfrId ?? 0; kMfrCache.set(kt, id); return id; }

// ── Groupes constructeur (par mfrId, résolus depuis getMakes ; multi-appartenance ex. Opel) ──
const GROUP_NAMES: Record<string, RegExp> = {
  PSA: /^(CITRO[ËE]N|PEUGEOT|DS|OPEL|VAUXHALL)/, VAG: /^(VOLKSWAGEN|VW|AUDI|SEAT|[SŠ]KODA|PORSCHE)/,
  RENAULT_NISSAN: /^(RENAULT|NISSAN|DACIA|INFINITI)/, MERCEDES: /^(MERCEDES|SMART)/, BMW: /^(BMW|MINI)/,
  TOYOTA: /^(TOYOTA|LEXUS)/, HYUNDAI_KIA: /^(HYUNDAI|KIA)/, VOLVO: /^(VOLVO|GEELY|POLESTAR)/,
  FCA: /^(FIAT|ALFA|LANCIA|JEEP|IVECO|MASERATI)/, HONDA: /^HONDA/, JLR: /^(JAGUAR|LAND.?ROVER)/,
  FORD: /^FORD/, PIAGGIO: /^PIAGGIO/, AIXAM: /^AIXAM/, GM: /^(OPEL|VAUXHALL|CHEVROLET)/,
};
const isNumericShort = (n: string) => n.length <= 6 && /^[0-9]+$/.test(n);

async function main() {
  const makes = await getMakes();
  const mfrToGroups = new Map<number, Set<string>>();
  for (const mk of makes as any[]) { const nm = String(mk.mfrName ?? '').toUpperCase(); for (const [g, re] of Object.entries(GROUP_NAMES)) if (re.test(nm)) { const s = mfrToGroups.get(mk.mfrId) ?? new Set<string>(); s.add(g); mfrToGroups.set(mk.mfrId, s); } }

  const CLIENT: Array<[number, string, string]> = [
    [10878, 'filtres-air', 'DS5'], [10878, 'filtres-huiles', 'DS5'], [10878, 'filtres-carburant', 'DS5'], [10878, 'compresseur-de-climatisation', 'DS5'],
    [2481, 'filtres-air', 'Cayenne'], [2481, 'filtres-huiles', 'Cayenne'], [2481, 'filtres-carburant', 'Cayenne'], [2481, 'compresseur-de-climatisation', 'Cayenne'],
    [117855, 'filtres-air', 'Mégane'], [117855, 'filtres-huiles', 'Mégane'], [117855, 'filtres-carburant', 'Mégane'],
    [101110, 'filtres-air', 'Transit'], [101110, 'filtres-huiles', 'Transit'], [101110, 'filtres-carburant', 'Transit'], [101110, 'courroie-de-distribution', 'Transit'], [101110, 'composants-et-courroie-accessoire', 'Transit'], [101110, 'compresseur-de-climatisation', 'Transit'],
    [106266, 'courroie-de-distribution', 'Vivaro'], [106266, 'composants-et-courroie-accessoire', 'Vivaro'], [106266, 'compresseur-de-climatisation', 'Vivaro'],
  ];
  const BATCH_KT: Array<[number, string]> = [[26848, 'Audi A4'], [106279, 'Volvo V40'], [136153, 'Hyundai Tucson'], [117840, 'Renault Talisman'], [105905, 'Trafic'], [107442, 'Iveco Daily'], [45231, 'Lexus RX'], [2481, 'Cayenne'], [13163, 'Classe M'], [14983, 'Sprinter Châssis'], [105287, 'Piaggio X8'], [132955, 'Aixam']];
  const BATCH_CAT = ['filtres-air', 'plaquettes-de-frein', 'composants-et-courroie-accessoire', 'compresseur-de-climatisation'];
  const combos = new Map<string, { kt: number; slug: string; label: string }>();
  for (const [kt, slug, lbl] of CLIENT) combos.set(`${kt}|${slug}`, { kt, slug, label: lbl });
  for (const [kt, lbl] of BATCH_KT) for (const slug of BATCH_CAT) if (!combos.has(`${kt}|${slug}`)) combos.set(`${kt}|${slug}`, { kt, slug, label: lbl });

  type Row = { kt: number; slug: string; label: string; grp: string[]; stock: number; r: Record<string, number>; fp: Record<string, any[]>; lostLinked: number; detail?: any[] };
  const rows: Row[] = []; const shaferShownR2 = new Set<string>(); let fpBudget = 300;
  const engCache = new Map<number, number[]>();

  for (const { kt, slug, label } of combos.values()) {
    const cat = await prisma.category.findUnique({ where: { slug }, select: { id: true } }); if (!cat) continue;
    if (!engCache.has(kt)) engCache.set(kt, await getEngineIds(kt, post).catch(() => []));
    const { nodeIds } = await resolveNodeIds(kt, slug);
    const arts = [...await fetchAll(kt, 'P', nodeIds)]; for (const e of engCache.get(kt)!) arts.push(...await fetchAll(e, 'M', nodeIds));
    const artNoIndex = new Set<string>(); const oeToCons = new Map<string, Set<number>>();
    for (const a of arts) { const an = normalizeRef(a.articleNumber); if (an) artNoIndex.add(an); for (const o of a.oemNumbers ?? []) { const on = normalizeRef(o.articleNumber); if (!on) continue; const s = oeToCons.get(on) ?? new Set<number>(); if (o.mfrId != null) s.add(o.mfrId); oeToCons.set(on, s); } }
    const mfrId = await kMfr(kt); const groups = mfrToGroups.get(mfrId) ?? new Set<string>();
    const inGroup = (cons: Set<number>) => [...cons].some(c => { const g = mfrToGroups.get(c); return g && [...g].some(x => groups.has(x)); });

    const stock = await prisma.product.findMany({ where: { categoryId: cat.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
    const r = { R0: 0, R1: 0, R2: 0 }; const fp: Record<string, any[]> = { R1: [], R2: [] };
    const isCompDS5 = kt === 10878 && slug === 'compresseur-de-climatisation';
    const isVivaroKit = kt === 106266 && slug === 'composants-et-courroie-accessoire';
    const detail: any[] = [];
    for (const p of stock) {
      const artNos = [normalizeRef(p.sku), normalizeRef(p.code)].filter(Boolean);
      const self = new Set(artNos);
      const oes = [...new Set(getRefs({ sku: null, code: null, crossCode: p.crossCode }).map(normalizeRef).filter(x => x && !self.has(x)))];
      const linked = artNos.some(a => artNoIndex.has(a));
      let oeBrand: { oe: string; cons: number[] } | null = null;
      for (const oe of oes) { const cons = oeToCons.get(oe); if (cons && inGroup(cons)) { oeBrand = { oe, cons: [...cons] }; break; } }
      const iamHit = oes.find(oe => artNoIndex.has(oe) && !isNumericShort(oe));
      const inR0 = linked, inR1 = linked || !!oeBrand, inR2 = inR1 || !!iamHit;
      if (inR0) r.R0++; if (inR1) r.R1++; if (inR2) r.R2++;
      if (inR2 && (p.sku?.startsWith('SKU-1781035188908-'))) shaferShownR2.add(p.sku);
      // FP résiduels : ajouté par R1/R2, pas LINKED → vérif linkage
      if ((inR1 && !linked) || (inR2 && !inR1)) {
        let here = -2; if (fpBudget > 0) { here = await linkage(p.sku ?? p.code ?? '', kt); fpBudget--; }
        if (here === 0) { const rule = (inR1 && !linked) ? 'R1' : 'R2'; fp[rule].push({ id: p.id, sku: p.sku, title: p.title.slice(0, 30), via: oeBrand ? `OE ${oeBrand.oe} cons=${oeBrand.cons.join(',')}` : `IAM ${iamHit}` }); }
      }
      if (isCompDS5 || isVivaroKit) detail.push({ id: p.id, sku: p.sku, title: p.title.slice(0, 34), R0: inR0, R1: inR1, R2: inR2, trigger: oeBrand ? `OE ${oeBrand.oe}→${oeBrand.cons.join(',')}` : iamHit ? `IAM ${iamHit}` : linked ? 'LINKED' : '—' });
    }
    rows.push({ kt, slug, label, grp: [...groups], stock: stock.length, r, fp, lostLinked: 0, detail: detail.length ? detail : undefined });
    console.log(`${label}/kt${kt} [${slug}] grp=${[...groups].join('+')||'∅'} stock=${stock.length} R0=${r.R0} R1=${r.R1} R2=${r.R2} fpR1=${fp.R1.length} fpR2=${fp.R2.length}`);
  }

  // ── Rapport ──
  const sum = (k: 'R0' | 'R1' | 'R2') => rows.reduce((s, x) => s + x.r[k], 0);
  const emptyOf = (k: 'R0' | 'R1' | 'R2') => rows.filter(x => x.r[k] === 0).length;
  const fpOf = (k: 'R1' | 'R2') => rows.reduce((s, x) => s + x.fp[k].length, 0);
  let md = `## PARTIE B — Comparatif R0 / R1 / R2 (${rows.length} combos uniques)\n\n`;
  md += `| Règle | Total affichés | FP résiduels (linkage=0) | Combos à 0 affiché | Ex-LINKED perdus |\n|---|---|---|---|---|\n`;
  md += `| R0 (LINKED) | ${sum('R0')} | 0 | ${emptyOf('R0')} | 0 |\n`;
  md += `| R1 (+OE_BRAND) | ${sum('R1')} | ${fpOf('R1')} | ${emptyOf('R1')} | 0 |\n`;
  md += `| R2 (+IAM_XREF) | ${sum('R2')} | ${fpOf('R1') + fpOf('R2')} | ${emptyOf('R2')} | 0 |\n\n`;
  md += `Couverture Shafer sous R2 (SKU Shafer affichés ≥1×) : **${shaferShownR2.size}**\n\n`;
  md += `### Combos tombant à 0 affiché\n- R0 : ${rows.filter(x => x.r.R0 === 0).map(x => `${x.label}/${x.slug}`).join(', ') || '(aucun)'}\n- R1 : ${rows.filter(x => x.r.R1 === 0).map(x => `${x.label}/${x.slug}`).join(', ') || '(aucun)'}\n- R2 : ${rows.filter(x => x.r.R2 === 0).map(x => `${x.label}/${x.slug}`).join(', ') || '(aucun)'}\n\n`;
  md += `### FP résiduels R1 (affiché via OE du groupe mais NON lié)\n`;
  const r1fp = rows.flatMap(x => x.fp.R1.map(f => `- ${x.label}/${x.slug} #${f.id} ${f.sku} « ${f.title} » — ${f.via}`));
  md += (r1fp.join('\n') || '(aucun)') + '\n\n';
  md += `### FP résiduels ajoutés par R2 (IAM_XREF, non lié)\n`;
  const r2fp = rows.flatMap(x => x.fp.R2.map(f => `- ${x.label}/${x.slug} #${f.id} ${f.sku} « ${f.title} » — ${f.via}`));
  md += (r2fp.join('\n') || '(aucun)') + '\n\n';
  for (const x of rows.filter(x => x.detail)) {
    md += `### Détail : ${x.label} / ${x.slug} (groupe ${x.grp.join('+') || '∅'})\n| Pièce | Réf | R0 | R1 | R2 | Déclencheur |\n|---|---|---|---|---|---|\n`;
    for (const d of x.detail!.sort((a: any, b: any) => (b.R2 ? 1 : 0) - (a.R2 ? 1 : 0))) md += `| ${d.title} | ${d.sku} | ${d.R0 ? '✓' : ''} | ${d.R1 ? '✓' : ''} | ${d.R2 ? '✓' : ''} | ${d.trigger} |\n`;
    md += '\n';
  }
  fs.writeFileSync(path.join(__dirname, 'binary-B.md'), md);
  fs.writeFileSync(path.join(__dirname, 'binary-B.json'), JSON.stringify(rows, null, 2));
  console.log(`\nR0=${sum('R0')} R1=${sum('R1')} R2=${sum('R2')} | FP R1=${fpOf('R1')} R2add=${fpOf('R2')} | Shafer R2=${shaferShownR2.size} | budget FP restant=${fpBudget}`);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
