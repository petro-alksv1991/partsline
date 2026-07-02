/**
 * PRÉ-REQUIS — reproduction des 5 cas client + classification des échecs.
 * LECTURE SEULE. Cible TOUJOURS la DB DigitalOcean (env). VIS déjà résolu (kTypes en dur).
 *
 * Pour chaque (plaque × catégorie en échec) :
 *   - set de VÉRITÉ = articles liés TecDoc P ∪ M (moteurs) sur le nodeId de la catégorie
 *   - flux ACTUEL = /api/search/results (buildOemSet SANS gate, perPage=50 simulé = 50 premiers)
 *   - classification : FP | FN | FN_via_M | MAPPING | TRONCATURE | NORMALISATION
 * Sortie : scripts/audit/CLIENT_CASES.md + scripts/audit/prereq-results.json
 */
import * as dotenv from 'dotenv'; dotenv.config({ quiet: true });
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { resolveNodeIds } from '../../lib/category-match';
import { buildOemSet, matchAndScoreOemSet, getRefs, normalize } from '../../lib/oem-match';
import { inferLinkageTargetType, type LinkageTargetType } from '../../lib/tecdoc';

const url = process.env.DATABASE_URL ?? '';
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: strip(url), ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: false } }) });
const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const EP = '/services/TecdocToCatDLB.jsonEndpoint', KEY = process.env.TECDOC_API_KEY!, PROV = parseInt(process.env.TECDOC_PROVIDER_ID!, 10);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let last = 0;
async function post(body: any): Promise<any> { const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); try { const r = await fetch(`${BASE}${EP}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(body) }); return await r.json(); } catch { return null; } }

const bodyArticles = (id: number, lt: string, nodeIds: number[], perPage: number) => ({ getArticles: { articleCountry: 'FR', provider: PROV, lang: 'fr', perPage, page: 1, includeOEMNumbers: true, includeGenericArticles: true, linkageTargetId: id, linkageTargetType: lt, ...(nodeIds.length ? { assemblyGroupNodeIds: nodeIds } : {}) } });
const bodyExact = (art: string, kType: number, lt: string) => ({ getArticles: { articleCountry: 'FR', provider: PROV, lang: 'fr', perPage: 5, page: 1, searchQuery: art, searchType: 0, searchMatchType: 'exact', linkageTargetId: kType, linkageTargetType: lt } });

type RawArt = { articleNumber: string; mfrId?: number; oemNumbers?: { articleNumber: string }[]; genericArticles?: { genericArticleDescription?: string }[] };
const toLib = (a: RawArt[]) => a.map(x => ({ articleNumber: x.articleNumber, oemNumbers: (x.oemNumbers ?? []).map(o => ({ articleNumber: o.articleNumber })), genericArticleDescription: x.genericArticles?.[0]?.genericArticleDescription ?? null }));

async function engineIds(kType: number, lt: LinkageTargetType): Promise<number[]> {
  // spec dit type:'V' — mais 'V' renvoie vide pour les LCV. On tente le type réel puis 'P' puis 'V'.
  for (const t of [lt, 'P', 'V']) {
    const j = await post({ getLinkageTargets: { linkageTargetCountry: 'fr', lang: 'fr', provider: PROV, linkageTargetIds: { type: t, id: kType }, perPage: 5, page: 1 } });
    const eng = j?.linkageTargets?.[0]?.engines;
    if (Array.isArray(eng) && eng.length) return eng.map((e: any) => e.id).filter(Boolean);
  }
  return [];
}

const CASES: Array<{ plate: string; kType: number; car: string; cats: Array<[string, string[]]> }> = [
  { plate: 'BV776KW', kType: 10878, car: 'Citroën DS5', cats: [['Filtres', ['filtres-air', 'filtres-huiles', 'filtres-carburant']], ['Compresseur clim', ['compresseur-de-climatisation']]] },
  { plate: 'EM561AQ', kType: 2481, car: 'Porsche Cayenne 92A', cats: [['Filtres', ['filtres-air', 'filtres-huiles', 'filtres-carburant']], ['Compresseur clim', ['compresseur-de-climatisation']]] },
  { plate: 'EA063ZY', kType: 117855, car: 'Renault Mégane IV', cats: [['Filtres', ['filtres-air', 'filtres-huiles', 'filtres-carburant']]] },
  { plate: 'DG503JB', kType: 101110, car: 'Ford Transit V363', cats: [['Filtres', ['filtres-air', 'filtres-huiles', 'filtres-carburant']], ['Courroies', ['courroie-de-distribution', 'composants-et-courroie-accessoire']], ['Galets', ['composants-et-courroie-accessoire']], ['Compresseur clim', ['compresseur-de-climatisation']]] },
  { plate: 'DS914AA', kType: 106266, car: 'Opel Vivaro B', cats: [['Courroies', ['courroie-de-distribution', 'composants-et-courroie-accessoire']], ['Galets', ['composants-et-courroie-accessoire']], ['Compresseur clim', ['compresseur-de-climatisation']]] },
];

async function main() {
  const out: any[] = [];
  for (const c of CASES) {
    const lt = (await inferLinkageTargetType(c.kType).catch(() => 'P')) as LinkageTargetType;
    const engs = await engineIds(c.kType, lt);
    for (const [famName, slugs] of c.cats) {
      for (const slug of slugs) {
        const cat = await prisma.category.findUnique({ where: { slug }, select: { id: true } });
        if (!cat) { out.push({ plate: c.plate, kType: c.kType, car: c.car, family: famName, slug, verdict: 'SLUG_ABSENT_DB' }); continue; }
        const { nodeIds } = await resolveNodeIds(c.kType, slug);
        const pRes = await post(bodyArticles(c.kType, lt, nodeIds, 1000));
        const pArts: RawArt[] = pRes?.articles ?? [];
        const pTotal = pRes?.totalMatchingArticles ?? pArts.length;
        // set M (moteurs)
        const mArts: RawArt[] = [];
        for (const eid of engs) { const mr = await post(bodyArticles(eid, 'M', nodeIds, 1000)); if (mr?.articles) mArts.push(...mr.articles); }
        const artNumP = new Set(pArts.map(a => normalize(a.articleNumber)));
        const artNumM = new Set(mArts.map(a => normalize(a.articleNumber)));
        const artNumTruth = new Set([...artNumP, ...artNumM]);
        const mExtra = [...artNumM].filter(n => !artNumP.has(n)).length;
        // oemSet ACTUEL (prod) = P tronqué à 50, SANS blocklist
        const oem50 = buildOemSet(toLib(pArts.slice(0, 50)));
        const oem1000 = buildOemSet(toLib(pArts));

        const stock = await prisma.product.findMany({ where: { categoryId: cat.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
        let fp = 0, fn = 0, fnViaM = 0, truncation = 0, ok = 0; const fpEx: any[] = [], fnEx: any[] = [];
        for (const p of stock) {
          const refs = getRefs(p).map(normalize);
          const shown50 = matchAndScoreOemSet(p, oem50, undefined) >= 1;
          const shown1000 = matchAndScoreOemSet(p, oem1000, undefined) >= 1;
          const inP = refs.some(r => artNumP.has(r));
          const inM = refs.some(r => artNumM.has(r) && !artNumP.has(r));
          const truth = inP || inM;
          if (shown50 && !truth) {
            // confirmer FP par linkage (cap 6)
            let confirmedFP = true;
            if (fpEx.length < 6) { const art = p.sku ?? p.code ?? ''; const j = await post(bodyExact(art, c.kType, lt)); confirmedFP = (j?.totalMatchingArticles ?? 0) === 0; }
            if (confirmedFP) { fp++; if (fpEx.length < 6) fpEx.push({ id: p.id, sku: p.sku, title: p.title.slice(0, 34), matched: refs.filter(r => oem50.has(r)).slice(0, 2) }); }
          } else if (truth && !shown50) {
            if (shown1000) { truncation++; }
            else if (inM) { fnViaM++; }
            fn++; if (fnEx.length < 6) fnEx.push({ id: p.id, sku: p.sku, title: p.title.slice(0, 34), inP, inM, truncation: shown1000 });
          } else if (truth && shown50) ok++;
        }
        const mapping = pTotal === 0;
        const verdict = mapping ? 'MAPPING (0 article sur le nodeId)' : [fp > 0 ? `FP=${fp}` : '', fn > 0 ? `FN=${fn}` : '', truncation > 0 ? `TRONC=${truncation}` : '', fnViaM > 0 ? `FN_viaM=${fnViaM}` : ''].filter(Boolean).join(' ') || 'OK';
        out.push({ plate: c.plate, kType: c.kType, car: c.car, family: famName, slug, lt, engines: engs, nodeIds, pTotal, mExtra, stock: stock.length, fp, fn, truncation, fnViaM, ok, mapping, verdict, fpEx, fnEx });
        console.log(`${c.plate}/kt${c.kType} [${famName}/${slug}] node=${nodeIds} P=${pTotal} M+${mExtra} stock=${stock.length} → ${verdict}`);
      }
    }
  }
  fs.writeFileSync(path.join(__dirname, 'prereq-results.json'), JSON.stringify(out, null, 2));

  // ── CLIENT_CASES.md ──
  let md = `# CLIENT_CASES.md — reproduction des 5 cas client (fixture régression n°1)\n\n`;
  md += `Résolu via VIS : EA063ZY→kType 117855 (Renault Mégane IV), DG503JB→kType 101110 (Ford Transit V363, LCV).\n`;
  md += `Méthode : set de vérité = articles liés TecDoc **P ∪ M** (moteurs) sur le nodeId de la catégorie ;\n`;
  md += `flux actuel = /api/search/results (buildOemSet sans gate, perPage=50). LECTURE SEULE, DB DigitalOcean.\n\n`;
  md += `| Plaque | Véhicule (kType) | Famille | slug | node | P | M+ | stock | FP | FN | Tronc | FN_M | Verdict |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const r of out) md += `| ${r.plate} | ${r.car} (${r.kType}) | ${r.family} | ${r.slug} | ${(r.nodeIds || []).join(',')} | ${r.pTotal ?? '—'} | ${r.mExtra ?? '—'} | ${r.stock ?? '—'} | ${r.fp ?? ''} | ${r.fn ?? ''} | ${r.truncation ?? ''} | ${r.fnViaM ?? ''} | ${r.verdict} |\n`;
  md += `\n## Détails & preuves\n\n`;
  for (const r of out) {
    if (r.verdict === 'OK' || r.verdict === 'SLUG_ABSENT_DB') continue;
    md += `### ${r.plate} — ${r.car} — ${r.family} / \`${r.slug}\` → **${r.verdict}**\n`;
    md += `- nodeIds=${(r.nodeIds || []).join(',')} · linkageType=${r.lt} · moteurs=[${(r.engines || []).join(',')}] · articles P=${r.pTotal} (M apporte +${r.mExtra})\n`;
    if (r.fpEx?.length) for (const e of r.fpEx) md += `  - 🔴 FP #${e.id} ${e.sku} "${e.title}" (matche via OE ${e.matched?.join(',')}, non lié)\n`;
    if (r.fnEx?.length) for (const e of r.fnEx) md += `  - 🟠 FN #${e.id} ${e.sku} "${e.title}" (lié: P=${e.inP} M=${e.inM} tronc=${e.truncation})\n`;
    md += `\n`;
  }
  md += `\n## Critère d'acceptation\nLe correctif MATCHING_V2 n'est validé que si chaque ligne ci-dessus passe à **OK** (ou FN justifié par absence réelle de linkage P∪M), et 0 FP.\n`;
  fs.writeFileSync(path.join(__dirname, 'CLIENT_CASES.md'), md);
  console.log(`\n✓ scripts/audit/CLIENT_CASES.md + prereq-results.json`);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
