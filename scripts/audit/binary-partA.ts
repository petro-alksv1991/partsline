/**
 * BINARY_REPORT — PARTIE A : classification des crossCodes (lecture seule).
 * Échantillon : 3000 réfs uniques Shafer + 500 non-Shafer → getArticles searchType=10 (any, exact).
 * Classe via searchQueryMatches[].matchType : OENumber→OE (logue constructeur mfrId), Article/Trade→IAM
 * (logue marque), EAN→EAN, sinon INCONNUE. Sortie : scripts/audit/binary-A.json + fragment MD.
 */
import * as dotenv from 'dotenv'; dotenv.config({ quiet: true });
import { PrismaPg } from '@prisma/adapter-pg'; import { PrismaClient } from '@prisma/client';
import * as fs from 'fs'; import * as path from 'path';
import { getRefs } from '../../lib/oem-match';
import { normalizeRef } from '../../lib/matching/normalizeRef';

const url = process.env.DATABASE_URL ?? ''; const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: strip(url), ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: false } }) });
const BASE = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const EP = '/services/TecdocToCatDLB.jsonEndpoint', KEY = process.env.TECDOC_API_KEY!, PROV = parseInt(process.env.TECDOC_PROVIDER_ID!, 10);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)); let last = 0;
async function st10(q: string): Promise<any> { const w = 300 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); try { const r = await fetch(`${BASE}${EP}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify({ getArticles: { articleCountry: 'FR', provider: PROV, lang: 'fr', perPage: 5, page: 1, searchQuery: q, searchType: 10, searchMatchType: 'exact', includeOEMNumbers: false } }) }); return await r.json(); } catch { return null; } }

const SHAFER = 'SKU-1781035188908-';
type Cls = 'OE' | 'IAM' | 'EAN' | 'INCONNUE' | 'ERR';
function classify(j: any): { cls: Cls; oeMfr: Array<[number, string]>; iamMfr: Array<[number, string]> } {
  if (!j) return { cls: 'ERR', oeMfr: [], iamMfr: [] };
  const arts: any[] = j.articles ?? [];
  if (arts.length === 0) return { cls: 'INCONNUE', oeMfr: [], iamMfr: [] };
  const oeMfr: Array<[number, string]> = [], iamMfr: Array<[number, string]> = []; let hasEAN = false;
  for (const a of arts) for (const m of (a.searchQueryMatches ?? [])) {
    const t = String(m.matchType ?? '');
    if (t === 'OENumber') { if (m.mfrId) oeMfr.push([m.mfrId, m.mfrName ?? '']); }
    else if (/article|trade/i.test(t)) iamMfr.push([a.mfrId ?? m.mfrId ?? 0, a.mfrName ?? m.mfrName ?? '']);
    else if (/ean|gtin/i.test(t) || m.type === 6) hasEAN = true;
  }
  if (oeMfr.length) return { cls: 'OE', oeMfr, iamMfr };
  if (iamMfr.length) return { cls: 'IAM', oeMfr, iamMfr };
  if (hasEAN) return { cls: 'EAN', oeMfr, iamMfr };
  // articles présents mais match non typé → IAM par défaut (articleNumber du fournisseur)
  return { cls: 'IAM', oeMfr, iamMfr: arts.slice(0, 1).map(a => [a.mfrId ?? 0, a.mfrName ?? '?'] as [number, string]) };
}

async function collect(shafer: boolean, target: number): Promise<string[]> {
  const rows = await prisma.product.findMany({ where: shafer ? { sku: { startsWith: SHAFER } } : { NOT: { sku: { startsWith: SHAFER } } }, select: { crossCode: true }, orderBy: { id: 'asc' } });
  for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; }
  const set = new Set<string>();
  for (const r of rows) { for (const raw of getRefs({ sku: null, code: null, crossCode: r.crossCode })) { const n = normalizeRef(raw); if (n) set.add(n); if (set.size >= target) return [...set]; } }
  return [...set];
}

async function main() {
  const shaferRefs = await collect(true, 3000);
  const otherRefs = await collect(false, 500);
  const dist: Record<string, Record<Cls, number>> = { Shafer: { OE: 0, IAM: 0, EAN: 0, INCONNUE: 0, ERR: 0 }, Autres: { OE: 0, IAM: 0, EAN: 0, INCONNUE: 0, ERR: 0 } };
  const oeCount = new Map<string, number>(), iamCount = new Map<string, number>();
  const run = async (refs: string[], grp: 'Shafer' | 'Autres') => {
    let i = 0;
    for (const ref of refs) {
      const c = classify(await st10(ref)); dist[grp][c.cls]++;
      if (c.cls === 'OE') for (const [id, nm] of c.oeMfr) oeCount.set(`${id}|${nm}`, (oeCount.get(`${id}|${nm}`) ?? 0) + 1);
      if (c.cls === 'IAM') for (const [id, nm] of c.iamMfr.slice(0, 1)) iamCount.set(`${id}|${nm}`, (iamCount.get(`${id}|${nm}`) ?? 0) + 1);
      if (++i % 250 === 0) console.log(`  ${grp} ${i}/${refs.length}`);
    }
  };
  console.log(`Shafer refs=${shaferRefs.length}, autres=${otherRefs.length}`);
  await run(shaferRefs, 'Shafer'); await run(otherRefs, 'Autres');

  const pct = (n: number, t: number) => t ? ((n / t) * 100).toFixed(1) + '%' : '—';
  const topN = (m: Map<string, number>, n: number) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k.split('|')[1]} (mfrId ${k.split('|')[0]}) : ${v}`);
  const sTot = shaferRefs.length, aTot = otherRefs.length;
  let md = `## PARTIE A — Classification des crossCodes (searchType=10 exact)\n\n`;
  md += `Échantillon : ${sTot} réfs uniques Shafer + ${aTot} non-Shafer.\n\n`;
  md += `| Classe | Shafer | % | Non-Shafer | % |\n|---|---|---|---|---|\n`;
  for (const c of ['OE', 'IAM', 'EAN', 'INCONNUE', 'ERR'] as Cls[]) md += `| ${c} | ${dist.Shafer[c]} | ${pct(dist.Shafer[c], sTot)} | ${dist.Autres[c]} | ${pct(dist.Autres[c], aTot)} |\n`;
  md += `\n**Top 10 constructeurs OE trouvés :**\n${topN(oeCount, 10).map(s => `- ${s}`).join('\n')}\n\n`;
  md += `**Top 15 marques IAM trouvées :**\n${topN(iamCount, 15).map(s => `- ${s}`).join('\n')}\n`;
  fs.writeFileSync(path.join(__dirname, 'binary-A.md'), md);
  fs.writeFileSync(path.join(__dirname, 'binary-A.json'), JSON.stringify({ dist, oe: [...oeCount], iam: [...iamCount] }, null, 2));
  console.log('\n' + md);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
