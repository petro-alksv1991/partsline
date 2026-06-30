/**
 * Audit catalogue final — AXE 2 (live, 12 catégories sans override) + AXE 3 (catégories manquantes).
 * AXE 2 : resolveNodeIds + getArticlesByVehicle sur 2 kTypes (Sprinter 32870, Fiat 119852) pour
 *         caractériser les 12 catégories en fallback (retourne-t-elle des articles ?).
 * AXE 3 : croise les groupes TecDoc (facettes) ayant des articles avec les nodeId couverts par
 *         SLUG_NODEID_OVERRIDE → groupe sans catégorie catalogue = candidat « catégorie manquante ».
 * LECTURE SEULE. Usage : DATABASE_URL=<prod> npx tsx scripts/audit-catalogue-axe23.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getArticlesByVehicle, getAssemblyGroupFacets, inferLinkageTargetType, DEFAULT_TECDOC_PARAMS, type LinkageTargetType } from '../lib/tecdoc';
import { resolveNodeIds, resolveNodeIdsDynamic, SLUG_NODEID_OVERRIDE } from '../lib/category-match';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let last = 0; async function throttle() { const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); }

const FALLBACK_CATS = ['lubrifiants-moteurs', 'liquides-de-transmission', 'liquide-de-refroidissement', 'lave-glace', 'nettoyant-frein', 'adblue', 'boulons-de-roue', '1-durite-de-turbo', 'liquide-de-frein', 'fluides-hydrauliques', 'nettoyant-plastique', 'huile-pour-compresseur'];
const KTS: Array<[number, string]> = [[32870, 'Sprinter'], [119852, 'Fiat Doblo']];

async function articles(kt: number, nodeIds: number[], lt: LinkageTargetType) {
  await throttle();
  const r = await getArticlesByVehicle({ kTypeNumber: kt, assemblyGroupNodeIds: nodeIds.length ? nodeIds : undefined, linkageTargetType: lt, fields: 'oem', ...DEFAULT_TECDOC_PARAMS, page: 1, perPage: 1000 }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));
  return r.totalMatchingArticles;
}

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE ⚠' : 'PROD'} | AXE 2 (live) + AXE 3\n`);

  console.log('═══ AXE 2 — 12 catégories sans override (fallback dynamique) ═══');
  for (const slug of FALLBACK_CATS) {
    const line: string[] = [];
    for (const [kt, lbl] of KTS) {
      const lt = await inferLinkageTargetType(kt).catch(() => 'P' as LinkageTargetType);
      const fr = await resolveNodeIds(kt, slug);
      let nodeIds = fr.nodeIds, via = fr.via;
      if (nodeIds.length === 0) { const dyn = await resolveNodeIdsDynamic(kt, slug, lt).catch(() => null); if (dyn && dyn.nodeIds.length) { nodeIds = dyn.nodeIds; via = 'dynamic:' + dyn.via; } }
      const n = nodeIds.length ? await articles(kt, nodeIds, lt) : -1;
      line.push(`${lbl}: nodeIds=[${nodeIds.join(',')}] via=${via} art=${n < 0 ? 'aucun node→fetch global' : n}`);
    }
    console.log(`  ${slug}\n     ${line.join('\n     ')}`);
  }

  console.log('\n═══ AXE 3 — groupes TecDoc avec articles SANS catégorie catalogue ═══');
  // nodeId déjà couverts par un override (au moins une catégorie les route).
  const covered = new Set<number>();
  for (const ids of Object.values(SLUG_NODEID_OVERRIDE)) for (const id of ids) covered.add(id);
  console.log(`nodeId couverts par SLUG_NODEID_OVERRIDE : ${covered.size}`);
  // Facettes (groupes feuilles avec articles) sur 3 kTypes variés ; on remonte les plus gros groupes non couverts.
  const probe: Array<[number, string]> = [[32870, 'Sprinter'], [59067, 'Golf'], [119852, 'Doblo']];
  const groupName = new Map<number, string>(); const groupMax = new Map<number, number>();
  for (const [kt] of probe) {
    const lt = await inferLinkageTargetType(kt).catch(() => 'P' as LinkageTargetType);
    await throttle();
    const facets = await getAssemblyGroupFacets(kt, lt, 'FR', 'fr').catch(() => []);
    for (const f of facets) { groupName.set(f.assemblyGroupNodeId, f.assemblyGroupName); groupMax.set(f.assemblyGroupNodeId, Math.max(groupMax.get(f.assemblyGroupNodeId) ?? 0, f.count)); }
  }
  const uncovered = [...groupMax.entries()].filter(([id]) => !covered.has(id)).sort((a, b) => b[1] - a[1]);
  console.log(`Groupes TecDoc non couverts (top 25 par #articles ; info — bcp sont des parents/agrégats normaux) :`);
  for (const [id, cnt] of uncovered.slice(0, 25)) console.log(`  ${id}  "${groupName.get(id)}"  max_count=${cnt}`);

  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
