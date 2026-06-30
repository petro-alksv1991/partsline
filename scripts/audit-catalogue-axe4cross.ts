/**
 * Audit catalogue final — AXE 4 (raffinement). Pour les produits dont le n° d'article propre
 * est inconnu de TecDoc (searchType=0=0 ou SKU interne) MAIS qui ont un crossCode, on teste si
 * AU MOINS UNE réf du crossCode est connue de TecDoc (searchType=1 OE, repli searchType=0).
 *   ≥1 réf trouvée → AFFICHABLE via OE crossCode.
 *   0 réf trouvée  → INVISIBLE (aucune réf reconnue → ne matchera aucun véhicule).
 * Lit docs/.audit-axe14.json. LECTURE SEULE. Sauvegarde docs/.audit-axe4.json.
 * Usage : DATABASE_URL=<prod> npx tsx scripts/audit-catalogue-axe4cross.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { writeFileSync, readFileSync, existsSync } from 'fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getRefs, normalize } from '../lib/oem-match';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const EP = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '') + '/services/TecdocToCatDLB.jsonEndpoint';
const KEY = process.env.TECDOC_API_KEY!, PID = Number(process.env.TECDOC_PROVIDER_ID);
const OUT = 'docs/.audit-axe4.json';

let last = 0;
async function throttle() { const w = 310 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); }
async function count(q: string, searchType: 0 | 1): Promise<number> {
  for (let i = 0; i < 3; i++) {
    await throttle();
    try {
      const body = { getArticles: { provider: PID, articleCountry: 'FR', lang: 'fr', perPage: 2, page: 1, searchQuery: q, searchType, searchMatchType: 'exact' } };
      const r = await fetch(EP, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(body) });
      if (!r.ok) { await sleep(500 * (i + 1)); continue; }
      const j = await r.json() as { totalMatchingArticles?: number; articles?: unknown[] };
      return j.totalMatchingArticles ?? j.articles?.length ?? 0;
    } catch { await sleep(500 * (i + 1)); }
  }
  return -1;
}

interface AxRow { id: number; sku: string | null; code: string | null; title: string; slug: string; queried: string; total: number; netErr: boolean; hasCrossCode: boolean }
interface Out { id: number; ref: string | null; title: string; slug: string; testedRefs: string[]; found: boolean; via: string }

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE ⚠' : 'PROD'} | AXE 4 raffinement crossCode\n`);
  const ax = (JSON.parse(readFileSync('docs/.audit-axe14.json', 'utf8')).rows as AxRow[]);
  // cibles : article propre inconnu de TecDoc (interne OU total=0 sans erreur réseau).
  const targets = ax.filter(r => (r.queried === '(SKU interne)' || (r.total === 0 && !r.netErr)));
  const ids = targets.map(r => r.id);
  const prods = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
  const pById = new Map(prods.map(p => [p.id, p]));

  const done = new Map<number, Out>();
  if (existsSync(OUT)) { try { for (const r of JSON.parse(readFileSync(OUT, 'utf8')).rows as Out[]) done.set(r.id, r); } catch {} }

  const out: Out[] = [];
  let i = 0, invisibles = 0;
  for (const t of targets) {
    i++;
    if (done.has(t.id)) { out.push(done.get(t.id)!); if (!done.get(t.id)!.found) invisibles++; continue; }
    const p = pById.get(t.id)!;
    // réfs du crossCode uniquement (sku/code déjà testés inconnus) — normalisées, dédupliquées, ≥4.
    const crossRefs = [...new Set(getRefs({ sku: null, code: null, crossCode: p.crossCode }).map(normalize).filter(n => n.length >= 4))].slice(0, 5);
    let found = false, via = '';
    for (const ref of crossRefs) {
      const oe = await count(ref, 1);
      if (oe > 0) { found = true; via = `OE ${ref}=${oe}`; break; }
      const art = await count(ref, 0);
      if (art > 0) { found = true; via = `art ${ref}=${art}`; break; }
    }
    if (!found) invisibles++;
    const rec: Out = { id: t.id, ref: p.sku ?? p.code, title: p.title, slug: t.slug, testedRefs: crossRefs, found, via };
    out.push(rec);
    if (i % 25 === 0) { writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), rows: out }, null, 2)); process.stdout.write(`  …${i}/${targets.length} invisibles=${invisibles}\n`); }
  }
  writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), rows: out }, null, 2));
  console.log(`\n✓ ${out.length} produits testés | AFFICHABLES via crossCode OE : ${out.filter(r => r.found).length} | INVISIBLES (aucune réf TecDoc) : ${invisibles}`);
  const byCat = new Map<string, number>();
  for (const r of out.filter(x => !x.found)) byCat.set(r.slug, (byCat.get(r.slug) ?? 0) + 1);
  console.log(`Invisibles par catégorie : ${[...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s}=${n}`).join(', ')}`);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
