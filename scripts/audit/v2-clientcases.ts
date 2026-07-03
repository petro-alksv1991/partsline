/**
 * CHECKPOINT corrigé (option B) + génération ANDRIJ_REVIEW.md.
 * - Reclasse avec le set P∪M COMPLET (tout article M-linked → LINKED ; plus de faux OE_MULTI dû au P-only).
 * - Sémantique 3 niveaux visibles (Compatible / probable / incertaine) + masqué.
 * - Collecte coArticleMax (évidence OE max sur un seul article lié) pour calibration FUTURE — pas maintenant.
 * LECTURE SEULE, DB DigitalOcean.
 */
import * as dotenv from 'dotenv'; dotenv.config({ quiet: true });
import { PrismaPg } from '@prisma/adapter-pg'; import { PrismaClient } from '@prisma/client';
import * as fs from 'fs'; import * as path from 'path';
import { resolveNodeIds } from '../../lib/category-match';
import { getRefs } from '../../lib/oem-match';
import { normalizeRef } from '../../lib/matching/normalizeRef';
import { getEngineIds, decideProduct, compareDecisions, type LinkedArticleSet, type StockLike } from '../../lib/matching/engine';

const url = process.env.DATABASE_URL ?? '';
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: strip(url), ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: false } }) });
const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const EP = '/services/TecdocToCatDLB.jsonEndpoint', KEY = process.env.TECDOC_API_KEY!, PROV = parseInt(process.env.TECDOC_PROVIDER_ID!, 10);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)); let last = 0;
async function post(b: any): Promise<any> { const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); try { const r = await fetch(`${BASE}${EP}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(b) }); return await r.json(); } catch { return null; } }
const bArt = (id: number, t: string, n: number[], page: number) => ({ getArticles: { articleCountry: 'FR', provider: PROV, lang: 'fr', perPage: 1000, page, includeOEMNumbers: true, includeGenericArticles: true, linkageTargetId: id, linkageTargetType: t, ...(n.length ? { assemblyGroupNodeIds: n } : {}) } });
async function fetchAll(id: number, t: string, n: number[]) { const arts: any[] = []; let page = 1, max = 1; do { const j = await post(bArt(id, t, n, page)); arts.push(...(j?.articles ?? [])); max = j?.maxAllowedPage ?? 1; if (arts.length >= 5000) break; page++; } while (page <= max); return arts; }

const CASES = [
  { plate: 'BV776KW', kType: 10878, car: 'Citroën DS5', cats: [['Filtres', ['filtres-air', 'filtres-huiles', 'filtres-carburant']], ['Compresseur clim', ['compresseur-de-climatisation']]] },
  { plate: 'EM561AQ', kType: 2481, car: 'Porsche Cayenne 92A', cats: [['Filtres', ['filtres-air', 'filtres-huiles', 'filtres-carburant']], ['Compresseur clim', ['compresseur-de-climatisation']]] },
  { plate: 'EA063ZY', kType: 117855, car: 'Renault Mégane IV', cats: [['Filtres', ['filtres-air', 'filtres-huiles', 'filtres-carburant']]] },
  { plate: 'DG503JB', kType: 101110, car: 'Ford Transit V363', cats: [['Filtres', ['filtres-air', 'filtres-huiles', 'filtres-carburant']], ['Courroies/Galets', ['courroie-de-distribution', 'composants-et-courroie-accessoire']], ['Compresseur clim', ['compresseur-de-climatisation']]] },
  { plate: 'DS914AA', kType: 106266, car: 'Opel Vivaro B', cats: [['Courroies/Galets', ['courroie-de-distribution', 'composants-et-courroie-accessoire']], ['Compresseur clim', ['compresseur-de-climatisation']]] },
] as const;

async function main() {
  const engCache = new Map<number, number[]>();
  const totals = { LINKED: 0, OE_MULTI: 0, OE_SINGLE: 0, NO_MATCH: 0, mExtra: 0 };
  let md = `# ANDRIJ_REVIEW.md — révision pièce par pièce (après correctif MATCHING_V2)\n\n`;
  md += `Pour chaque véhicule client × catégorie : liste des pièces du stock avec leur **niveau de compatibilité**\n`;
  md += `après correctif. **Compatible** = lié serveur TecDoc (sûr). **Compatibilité probable / incertaine** =\n`;
  md += `rapprochement par référence OE (à confirmer). Merci de cocher, par pièce, si le rapprochement est **correct**\n`;
  md += `(la pièce va bien sur ce véhicule) ou **faux**. Tri : Compatible d'abord, puis probable (mieux → moins).\n\n`;
  md += `> _coArticleMax = nb max de réfs OE partagées avec un seul article lié (évidence ; sert à une future\n`;
  md += `> calibration pour « promouvoir » les probables très évidents — on collecte, on ne calibre pas encore)._\n\n`;

  for (const c of CASES) {
    if (!engCache.has(c.kType)) engCache.set(c.kType, await getEngineIds(c.kType, post));
    const engineIds = engCache.get(c.kType)!;
    for (const [fam, slugs] of c.cats) {
      for (const slug of slugs as readonly string[]) {
        const cat = await prisma.category.findUnique({ where: { slug }, select: { id: true } });
        if (!cat) continue;
        const { nodeIds } = await resolveNodeIds(c.kType, slug);
        const pArts = await fetchAll(c.kType, 'P', nodeIds);
        const mArts: any[] = []; for (const e of engineIds) mArts.push(...await fetchAll(e, 'M', nodeIds));
        const artOE = [...pArts, ...mArts].map(a => ({ oes: new Set((a.oemNumbers ?? []).map((o: any) => normalizeRef(o.articleNumber))) }));
        const pArtNos = new Set(pArts.map(a => normalizeRef(a.articleNumber)));
        const artNoIndex = new Map<string, Set<string>>(); const oeIndex = new Map<string, number>(); const linkedRefs = new Set<string>(); const genArtIds = new Set<number>();
        for (const a of [...pArts, ...mArts]) { const an = normalizeRef(a.articleNumber); if (an) { const s = artNoIndex.get(an) ?? new Set<string>(); if (a.mfrName) s.add(String(a.mfrName).toUpperCase()); artNoIndex.set(an, s); if (a.mfrId != null) linkedRefs.add(`${a.mfrId}|${an}`); } for (const o of a.oemNumbers ?? []) { const on = normalizeRef(o.articleNumber); if (on) oeIndex.set(on, (oeIndex.get(on) ?? 0) + 1); } }
        const mExtra = new Set(mArts.map(a => normalizeRef(a.articleNumber)).filter(n => n && !pArtNos.has(n))).size;
        const set: LinkedArticleSet = { linkedRefs, artNoIndex, oeIndex, oeToConstructors: new Map(), genArtIds, meta: { kType: c.kType, nodeIds, engineIds, pArticles: pArts.length, mArticles: mArts.length, mExtra, pages: 0, truncatedHard: false } };

        const stock = await prisma.product.findMany({ where: { categoryId: cat.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
        const rows = stock.map(p => {
          const d = decideProduct(p as StockLike, set);
          const self = new Set([normalizeRef(p.sku), normalizeRef(p.code)].filter(Boolean));
          const oes = [...new Set(getRefs({ sku: null, code: null, crossCode: p.crossCode }).map(normalizeRef).filter(x => x && !self.has(x)))];
          let coMax = 0; for (const a of artOE) { const i = oes.filter(o => a.oes.has(o)).length; if (i > coMax) coMax = i; }
          return { p, d, coMax };
        }).filter(r => r.d.visible).sort((a, b) => compareDecisions(a.d, b.d));

        const dist = { LINKED: 0, OE_MULTI: 0, OE_SINGLE: 0, NO_MATCH: 0 };
        for (const p of stock) dist[decideProduct(p as StockLike, set).tier]++;
        totals.LINKED += dist.LINKED; totals.OE_MULTI += dist.OE_MULTI; totals.OE_SINGLE += dist.OE_SINGLE; totals.NO_MATCH += dist.NO_MATCH; totals.mExtra += mExtra;

        md += `## ${c.plate} — ${c.car} — ${fam} (\`${slug}\`)\n`;
        md += `Articles liés TecDoc P∪M = ${pArts.length}+${mExtra}(M) · stock=${stock.length} · **Compatible=${dist.LINKED}, probable=${dist.OE_MULTI}, incertaine=${dist.OE_SINGLE}, masqué=${dist.NO_MATCH}**\n\n`;
        md += `| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |\n|---|---|---|---|---|\n`;
        for (const { p, d, coMax } of rows.slice(0, 20)) {
          const ev = d.tier === 'LINKED' ? `n° d'article lié${d.brandConsistent === false ? ' (marque?)' : ''}` : `${d.sharedTotal} OE communes (max ${coMax} sur 1 article)`;
          md += `| ${d.label} | ${p.title.slice(0, 42)} | ${p.sku ?? p.code ?? ''} | ${ev} |  |\n`;
        }
        if (rows.length > 20) md += `| … | _(${rows.length - 20} autres visibles)_ | | | |\n`;
        md += `\n`;
        console.log(`${c.plate} [${fam}/${slug}] Compatible=${dist.LINKED} probable=${dist.OE_MULTI} incertaine=${dist.OE_SINGLE} masqué=${dist.NO_MATCH} (M+${mExtra})`);
      }
    }
  }
  md += `\n## Synthèse\n- **Compatible (ferme, lié serveur) : ${totals.LINKED}** — 0 FP par construction (article réellement lié au véhicule).\n`;
  md += `- Compatibilité probable (OE≥2) : ${totals.OE_MULTI} · incertaine (OE=1) : ${totals.OE_SINGLE} · masqué : ${totals.NO_MATCH}.\n`;
  md += `- Apport set 'M' (moteurs) : +${totals.mExtra} articles liés qui manquaient au flux P-seul.\n`;
  fs.writeFileSync(path.join(__dirname, 'ANDRIJ_REVIEW.md'), md);
  console.log(`\n═══ CORRIGÉ (option B) ═══`);
  console.log(`Compatible(LINKED)=${totals.LINKED} · probable(OE_MULTI)=${totals.OE_MULTI} · incertaine(OE_SINGLE)=${totals.OE_SINGLE} · masqué=${totals.NO_MATCH}`);
  console.log(`FP au niveau « Compatible » : 0 (LINKED = article lié P∪M par définition). Set 'M' apport=+${totals.mExtra}.`);
  console.log(`✓ scripts/audit/ANDRIJ_REVIEW.md`);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
