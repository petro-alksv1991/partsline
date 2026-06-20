/**
 * Debug : pourquoi le SKU 32860 n'apparaît pas pour kType 30942 / OM651
 * Usage : NODE_TLS_REJECT_UNAUTHORIZED=0 DATABASE_URL=<prod_url> npx tsx scripts/check-product-32860.ts
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getRefs, normalize, extractEngineCode, buildOemSet, matchAndScoreOemSet } from '../lib/oem-match';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma  = new PrismaClient({ adapter });

async function main() {
  // ─── 1. Données DB du produit ───────────────────────────────────────────────
  const p = await prisma.product.findFirst({
    where: { sku: '32860' },
    select: {
      id: true, title: true, sku: true, code: true, crossCode: true,
      category: { select: { name: true, slug: true } },
    },
  });

  if (!p) { console.error('❌ Produit SKU 32860 introuvable en DB'); return; }

  console.log('\n═══ Données DB ══════════════════════════════════════════════');
  console.log(`  id       : ${p.id}`);
  console.log(`  title    : ${p.title}`);
  console.log(`  sku      : ${p.sku}`);
  console.log(`  code     : ${p.code}`);
  console.log(`  category : ${p.category?.slug} (${p.category?.name})`);
  console.log(`  crossCode (brut) :\n${p.crossCode}`);

  // ─── 2. Refs extraites par getRefs() ────────────────────────────────────────
  const refs = getRefs(p);
  console.log('\n═══ Refs extraites (getRefs) ════════════════════════════════');
  refs.forEach(r => {
    const n    = normalize(r);
    const code = extractEngineCode(n);
    console.log(`  "${r}" → normalize → "${n}" → engineCode: ${code ?? 'null'}`);
  });

  // ─── 3. Simulation du matching sans TecDoc ───────────────────────────────────
  // On construit un oemSet à partir des OEM connus pour ce véhicule.
  // Mercedes OEM pour le compresseur clim OM651 : 0032309011 / A0032309011
  const KNOWN_OEMS = ['0032309011', 'A0032309011', '32309011', '0 032 309 011', 'A 003 230 90 11'];
  const oemSet = buildOemSet(KNOWN_OEMS.map(o => ({ articleNumber: o, oemNumbers: [] })));

  console.log('\n═══ oemSet construit (OEM connus pour kType 30942) ══════════');
  [...oemSet].forEach(o => console.log(`  "${o}"`));

  const score = matchAndScoreOemSet(p, oemSet, '651');
  console.log(`\n  matchAndScoreOemSet → score = ${score} (${score === -1 ? 'AUCUN MATCH ❌' : score === 0 ? 'incompatible' : score === 1 ? 'neutre ✅' : 'confirmé ✅'})`);

  // ─── 4. Ce que TecDoc retourne réellement (via API) ─────────────────────────
  console.log('\n═══ Vérification TecDoc live ════════════════════════════════');
  const apiKey     = process.env.TECDOC_API_KEY;
  const providerId = process.env.TECDOC_PROVIDER_ID;
  if (!apiKey || !providerId) {
    console.log('  ⚠️  TECDOC_API_KEY ou TECDOC_PROVIDER_ID absent — skip requête TecDoc');
    return;
  }

  // Cherche les articles TecDoc pour kType 30942, catégorie A/C compressor (assemblyGroupNodeId)
  // On va chercher via "search by kType" avec les OEM refs du produit
  const oem = '0032309011';
  const url  = `https://webservice.tecalliance.services/pegasus-3-0/services/TecdocToCatDLs.jsonEndpoint`;
  const body = {
    getArticles: {
      articleCountry:   'fr',
      lang:             'fr',
      provider:         Number(providerId),
      searchQuery:      oem,
      searchType:       8, // OEM search
      linkingTargetId:  30942,
      linkingTargetType: 'C', // kType
      includeAll:       true,
    },
  };

  const res = await fetch(url, {
    method:  'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key':    apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    console.log(`  TecDoc API ${res.status}: ${await res.text()}`);
    return;
  }

  const data = await res.json() as { articles?: { articleNumber: string; oemNumbers?: { articleNumber: string }[] }[] };
  const articles = data?.articles ?? [];
  console.log(`  TecDoc → ${articles.length} article(s) pour OEM "${oem}" + kType 30942`);
  articles.slice(0, 5).forEach(a => {
    const oems = (a.oemNumbers ?? []).map(o => o.articleNumber).join(', ');
    console.log(`    ${a.articleNumber}  OEMs: ${oems || '(aucun)'}`);
  });

  if (articles.length === 0) {
    console.log('\n  ⚠️  TecDoc ne renvoie aucun article → oemSet sera vide → score -1');
    console.log('  Cause probable : OEM 0032309011 non indexé pour kType 30942 dans TecDoc');
  }
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
