/**
 * Audit catalogue final — AXE 1 (mal catégorisés) + AXE 4 (invisibles TecDoc).
 * Un seul passage searchType=0 par produit en stock à réf exploitable :
 *   - genericArticleDescription réel (AXE 1 : cohérence avec la catégorie DB)
 *   - total global (AXE 4 : 0 → article inconnu de TecDoc)
 * LECTURE SEULE. Sauvegarde docs/.audit-axe14.json pour analyse + rédaction.
 * Usage : DATABASE_URL=<prod> npx tsx scripts/audit-catalogue-axe14.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const EP = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '') + '/services/TecdocToCatDLB.jsonEndpoint';
const KEY = process.env.TECDOC_API_KEY!, PID = Number(process.env.TECDOC_PROVIDER_ID);
const INTERNAL_SKU = /^SKU-\d/i;
const OUT = 'docs/.audit-axe14.json';

let last = 0;
async function throttle() { const w = 320 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now(); }

// searchType=0 exact : total + genericArticleDescriptions distinctes + mfr. Retry sur erreur réseau.
async function search0(q: string): Promise<{ total: number; descs: string[]; mfr: string } | null> {
  for (let i = 0; i < 4; i++) {
    await throttle();
    try {
      const body = { getArticles: { provider: PID, articleCountry: 'FR', lang: 'fr', perPage: 10, page: 1, includeGenericArticles: true, searchQuery: q, searchType: 0, searchMatchType: 'exact' } };
      const r = await fetch(EP, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(body) });
      if (!r.ok) { await sleep(600 * (i + 1)); continue; }
      const j = await r.json() as { totalMatchingArticles?: number; articles?: Array<{ mfrName?: string; genericArticles?: Array<{ genericArticleDescription?: string }> }> };
      const arts = j.articles ?? [];
      const descs = [...new Set(arts.map(a => a.genericArticles?.[0]?.genericArticleDescription).filter((x): x is string => !!x))];
      return { total: j.totalMatchingArticles ?? arts.length ?? 0, descs, mfr: arts[0]?.mfrName ?? '' };
    } catch { await sleep(600 * (i + 1)); }
  }
  return null; // échec réseau persistant
}

interface Row { id: number; sku: string | null; code: string | null; title: string; slug: string; hasCrossCode: boolean; queried: string; total: number; descs: string[]; mfr: string; netErr: boolean }

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE ⚠' : 'PROD'} | AXE 1+4\n`);
  const cats = await prisma.category.findMany({ select: { id: true, slug: true } });
  const catSlug = new Map(cats.map(c => [c.id, c.slug]));
  const stock = await prisma.product.findMany({
    where: { isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
    select: { id: true, sku: true, code: true, crossCode: true, title: true, categoryId: true },
  });

  // Reprise : si un JSON partiel existe, on garde les lignes déjà calculées (idempotence/coupure réseau).
  const done = new Map<number, Row>();
  if (existsSync(OUT)) { try { for (const r of (JSON.parse(readFileSync(OUT, 'utf8')).rows as Row[])) done.set(r.id, r); } catch {} }
  console.log(`Stock=${stock.length} | déjà calculés=${done.size}`);

  const rows: Row[] = [];
  let i = 0, net = 0;
  for (const p of stock) {
    i++;
    if (done.has(p.id)) { rows.push(done.get(p.id)!); continue; }
    const slug = catSlug.get(p.categoryId) ?? `#${p.categoryId}`;
    const hasCrossCode = !!(p.crossCode && p.crossCode.trim().length > 0);
    const ref = p.sku ?? p.code ?? '';
    const internal = INTERNAL_SKU.test(ref) || !ref;
    let total = 0, descs: string[] = [], mfr = '', netErr = false, queried = ref;
    if (!internal) {
      let res = await search0(ref);
      if (res && res.total === 0 && p.code && p.code !== ref) { const r2 = await search0(p.code); if (r2 && r2.total > 0) { res = r2; queried = p.code; } }
      if (res === null) { netErr = true; net++; } else { total = res.total; descs = res.descs; mfr = res.mfr; }
    } else { queried = '(SKU interne)'; }
    rows.push({ id: p.id, sku: p.sku, code: p.code, title: p.title, slug, hasCrossCode, queried, total, descs, mfr, netErr });
    if (i % 50 === 0) { writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2)); process.stdout.write(`  …${i}/${stock.length} (netErr=${net})\n`); }
  }
  mkdirSync('docs', { recursive: true });
  writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2));
  console.log(`\n✓ ${rows.length} lignes → ${OUT} | erreurs réseau persistantes : ${net}`);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
