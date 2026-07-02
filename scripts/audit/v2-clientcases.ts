/**
 * CHECKPOINT Phase 0+1 — 5 cas client AVANT (flux actuel) / APRÈS (MATCHING_V2) via lib/matching/engine.
 * Sorties imposées : distribution par tier, contrôle de dégénérescence Tier 1 (mapping marque),
 * apport du set 'M', FN de troncature récupérés. LECTURE SEULE, DB DigitalOcean.
 */
import * as dotenv from 'dotenv'; dotenv.config({ quiet: true });
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs'; import * as path from 'path';
import { resolveNodeIds } from '../../lib/category-match';
import { buildOemSet, matchAndScoreOemSet, normalize } from '../../lib/oem-match';
import { fetchLinkedArticleSet, decideProduct, getEngineIds, type LinkedArticleSet } from '../../lib/matching/engine';

const url = process.env.DATABASE_URL ?? '';
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: strip(url), ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: false } }) });
const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const EP = '/services/TecdocToCatDLB.jsonEndpoint', KEY = process.env.TECDOC_API_KEY!, PROV = parseInt(process.env.TECDOC_PROVIDER_ID!, 10);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)); let last = 0;
async function post(b: any): Promise<any> { const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); try { const r = await fetch(`${BASE}${EP}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(b) }); return await r.json(); } catch { return null; } }
const bodyP50 = (kt: number, nodeIds: number[]) => ({ getArticles: { articleCountry: 'FR', provider: PROV, lang: 'fr', perPage: 50, page: 1, includeOEMNumbers: true, linkageTargetId: kt, linkageTargetType: 'P', ...(nodeIds.length ? { assemblyGroupNodeIds: nodeIds } : {}) } });
const bodyExact = (art: string, kt: number) => ({ getArticles: { articleCountry: 'FR', provider: PROV, lang: 'fr', perPage: 5, page: 1, searchQuery: art, searchType: 0, searchMatchType: 'exact', linkageTargetId: kt, linkageTargetType: 'P' } });
async function linkage(art: string, kt: number): Promise<number> { if (!art) return -1; const j = await post(bodyExact(art, kt)); return j?.totalMatchingArticles ?? -1; }

const CASES = [
  { plate: 'BV776KW', kType: 10878, car: 'Citroën DS5', cats: [['Filtres', ['filtres-air', 'filtres-huiles', 'filtres-carburant']], ['Compresseur', ['compresseur-de-climatisation']]] },
  { plate: 'EM561AQ', kType: 2481, car: 'Porsche Cayenne 92A', cats: [['Filtres', ['filtres-air', 'filtres-huiles', 'filtres-carburant']], ['Compresseur', ['compresseur-de-climatisation']]] },
  { plate: 'EA063ZY', kType: 117855, car: 'Renault Mégane IV', cats: [['Filtres', ['filtres-air', 'filtres-huiles', 'filtres-carburant']]] },
  { plate: 'DG503JB', kType: 101110, car: 'Ford Transit V363', cats: [['Filtres', ['filtres-air', 'filtres-huiles', 'filtres-carburant']], ['Courroies', ['courroie-de-distribution', 'composants-et-courroie-accessoire']], ['Compresseur', ['compresseur-de-climatisation']]] },
  { plate: 'DS914AA', kType: 106266, car: 'Opel Vivaro B', cats: [['Courroies', ['courroie-de-distribution', 'composants-et-courroie-accessoire']], ['Compresseur', ['compresseur-de-climatisation']]] },
] as const;

async function main() {
  const rows: any[] = [];
  const engCache = new Map<number, number[]>();
  for (const c of CASES) {
    if (!engCache.has(c.kType)) engCache.set(c.kType, await getEngineIds(c.kType, post));
    const engineIds = engCache.get(c.kType)!;
    for (const [fam, slugs] of c.cats) {
      for (const slug of slugs as readonly string[]) {
        const cat = await prisma.category.findUnique({ where: { slug }, select: { id: true } });
        if (!cat) continue;
        const { nodeIds } = await resolveNodeIds(c.kType, slug);
        const set: LinkedArticleSet = await fetchLinkedArticleSet(c.kType, nodeIds, { engineIds, post });
        const p50 = await post(bodyP50(c.kType, nodeIds));
        const oem50 = buildOemSet((p50?.articles ?? []).map((a: any) => ({ articleNumber: a.articleNumber, oemNumbers: (a.oemNumbers ?? []).map((o: any) => ({ articleNumber: o.articleNumber })), genericArticleDescription: null })));

        const stock = await prisma.product.findMany({ where: { categoryId: cat.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
        const dist = { LINKED: 0, OE_MULTI: 0, OE_SINGLE: 0, NO_MATCH: 0 };
        let beforeShown = 0, recoveredFN = 0, residualFPcand: any[] = [], brandOK = 0, brandBad = 0, brandNA = 0;
        for (const p of stock) {
          const d = decideProduct(p, set);
          dist[d.tier]++;
          const before = matchAndScoreOemSet(p, oem50, undefined) >= 1;
          if (before) beforeShown++;
          if (d.tier === 'LINKED') { if (!before) recoveredFN++; if (d.brandConsistent === true) brandOK++; else if (d.brandConsistent === false) brandBad++; else brandNA++; }
          if (d.tier === 'OE_MULTI') residualFPcand.push(p); // à confirmer par linkage (LINKED = lié par déf.)
        }
        // confirmer les résidus FP (OE_MULTI non liés) par linkage, cap 8
        let residualFP = 0; const fpEx: any[] = [];
        for (const p of residualFPcand.slice(0, 8)) { const art = p.sku ?? p.code ?? ''; const lk = await linkage(art, c.kType); if (lk === 0) { residualFP++; if (fpEx.length < 3) fpEx.push({ id: p.id, sku: p.sku, title: p.title.slice(0, 32) }); } }
        if (residualFPcand.length > 8) residualFP = Math.round(residualFP * residualFPcand.length / 8); // extrapolation prudente

        rows.push({ plate: c.plate, car: c.car, kType: c.kType, family: fam, slug, nodeIds, engineIds, mExtra: set.meta.mExtra, pArticles: set.meta.pArticles, artNoIndexSize: set.artNoIndex.size, stock: stock.length, dist, beforeShown, afterCompat: dist.LINKED + dist.OE_MULTI, afterUncertain: dist.OE_SINGLE, afterHidden: dist.NO_MATCH, recoveredFN, residualFP, brandOK, brandBad, brandNA, fpEx });
        console.log(`${c.plate} [${fam}/${slug}] node=${nodeIds} M+${set.meta.mExtra} | tiers L=${dist.LINKED} OEm=${dist.OE_MULTI} OEs=${dist.OE_SINGLE} no=${dist.NO_MATCH} | avant=${beforeShown} recFN=${recoveredFN} résiduFP≈${residualFP} | marque ok/bad/na=${brandOK}/${brandBad}/${brandNA}`);
      }
    }
  }
  fs.writeFileSync(path.join(__dirname, 'v2-checkpoint.json'), JSON.stringify(rows, null, 2));
  const t = (k: string) => rows.reduce((s, r) => s + (r[k] || 0), 0);
  const distSum = rows.reduce((a, r) => ({ LINKED: a.LINKED + r.dist.LINKED, OE_MULTI: a.OE_MULTI + r.dist.OE_MULTI, OE_SINGLE: a.OE_SINGLE + r.dist.OE_SINGLE, NO_MATCH: a.NO_MATCH + r.dist.NO_MATCH }), { LINKED: 0, OE_MULTI: 0, OE_SINGLE: 0, NO_MATCH: 0 });
  console.log('\n═══ CHECKPOINT ═══');
  console.log('Distribution tiers (somme):', JSON.stringify(distSum));
  console.log(`Set 'M' apport (mExtra somme) : ${t('mExtra')} (attendu ≥10)`);
  console.log(`FN récupérés (LINKED non affichés avant) : ${t('recoveredFN')} (attendu ~31 : 21 tronc + 10 M)`);
  console.log(`Résidu FP (OE_MULTI non liés) : ${t('residualFP')}`);
  console.log(`Contrôle marque Tier1 : ok=${t('brandOK')} incohérent=${t('brandBad')} indéterminé=${t('brandNA')} — dégénérescence si LINKED total=0 : ${distSum.LINKED === 0 ? '⚠ OUI' : 'non'}`);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
