/**
 * Vérif ciblée post-correctif batch 2 : pour les seuls couples (produit × kType) des 18 nouveaux
 * overrides 'incompatible', reproduit la shown-list de route.ts et confirme que chaque produit a
 * DISPARU de l'affichage (matchait l'oemSet → désormais exclu par l'override). Lecture seule.
 * Usage : DATABASE_URL=<prod> npx tsx scripts/verify-batch2-overrides-applied.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getArticlesByVehicle, getVehicleDetails, inferLinkageTargetType, DEFAULT_TECDOC_PARAMS, type LinkageTargetType } from '../lib/tecdoc';
import { resolveNodeIds } from '../lib/category-match';
import { buildOemSet, matchAndScoreOemSet } from '../lib/oem-match';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

type Stock = { id: number; sku: string | null; code: string | null; crossCode: string | null; title: string };

async function main() {
  // Cibles = les overrides batch 2 (note 'QA 2026-06-30 batch2').
  const ovs = await prisma.productKtypeOverride.findMany({
    where:  { note: { startsWith: 'QA 2026-06-30 batch2' } },
    select: { productId: true, kTypeNumber: true, status: true, product: { select: { category: { select: { slug: true } } } } },
  });
  // Regroupe par (kType, slug).
  const groups = new Map<string, { kt: number; slug: string; targets: number[] }>();
  for (const o of ovs) {
    const slug = o.product?.category?.slug ?? '?';
    const key = `${o.kTypeNumber}|${slug}`;
    const g = groups.get(key) ?? { kt: o.kTypeNumber, slug, targets: [] };
    g.targets.push(o.productId);
    groups.set(key, g);
  }
  console.log(`Vérif post-correctif : ${ovs.length} overrides batch 2 répartis sur ${groups.size} couples (kType × catégorie)\n`);

  let ok = 0, ko = 0;
  for (const g of groups.values()) {
    await sleep(300);
    const linkage = await inferLinkageTargetType(g.kt).catch(() => 'P' as LinkageTargetType);
    await sleep(300);
    const details = await getVehicleDetails(g.kt).catch(() => null);
    const enginePrefix = details?.engineCode?.match(/\d{3}/)?.[0];
    const { nodeIds } = await resolveNodeIds(g.kt, g.slug);
    await sleep(300);
    const res = await getArticlesByVehicle({
      kTypeNumber: g.kt, assemblyGroupNodeIds: nodeIds.length ? nodeIds : undefined,
      fields: 'oem', ...DEFAULT_TECDOC_PARAMS, page: 1, perPage: 1000,
    }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));
    const oemSet = buildOemSet(res.articles);

    const stock = await prisma.product.findMany({
      where:  { category: { slug: g.slug }, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
      select: { id: true, sku: true, code: true, crossCode: true, title: true },
    }) as Stock[];
    const ovMap = new Map((await prisma.productKtypeOverride.findMany({
      where: { kTypeNumber: g.kt, productId: { in: stock.map(p => p.id) } }, select: { productId: true, status: true },
    })).map(o => [o.productId, o.status]));

    // shown-list façon route : score>=1 (hors incompatible) + score==0 (hors incompatible).
    const scored = stock.map(p => ({ p, score: matchAndScoreOemSet(p, oemSet, enginePrefix) })).filter(x => x.score >= 0);
    const shown = new Set<number>(scored.filter(x => ovMap.get(x.p.id) !== 'incompatible').map(x => x.p.id));

    console.log(`■ kType ${g.kt} / ${g.slug} — nodeIds=[${nodeIds.join(',')}] articles=${res.totalMatchingArticles} | affichés (après correctif)=${shown.size}`);
    for (const pid of g.targets) {
      const sc = scored.find(x => x.p.id === pid);
      const matched = (sc?.score ?? -1) >= 0;           // matchait l'oemSet (aurait dû s'afficher)
      const hidden  = !shown.has(pid);                  // absent de la shown-list
      const pass = matched && hidden;                    // disparu grâce à l'override
      console.log(`    ${pass ? '✓' : '✗'} produit ${pid} ${sc?.p.sku ?? ''} — matchait=${matched}(score ${sc?.score ?? 'n/a'}) | masqué=${hidden} ${pass ? '→ DISPARU ✓' : '→ ANOMALIE'}`);
      pass ? ok++ : ko++;
    }
  }
  console.log(`\n═══ ${ko === 0 ? 'TOUS DISPARUS ✓' : `${ko} ANOMALIE(S) ✗`} — ${ok}/${ok + ko} produits confirmés masqués ═══`);
  await prisma.$disconnect();
  process.exit(ko === 0 ? 0 : 1);
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
