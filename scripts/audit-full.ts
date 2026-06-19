/**
 * Audit systématique complet — Phase 1 + Phase 3
 * Usage : NODE_TLS_REJECT_UNAUTHORIZED=0 DATABASE_URL=<prod_url> npx tsx scripts/audit-full.ts
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma  = new PrismaClient({ adapter });

function slugifyOld(s: string): string {
  if (!s) return '';
  return s.toLowerCase().replace(/[^a-zа-яіїє0-9\s-]/gi, '').trim().replace(/\s+/g, '-');
}
function slugifyNew(s: string): string {
  if (!s) return '';
  return s.toLowerCase().replace(/['''`]/g, ' ').replace(/[^a-zа-яіїє0-9\s-]/gi, '').trim().replace(/\s+/g, '-');
}
const normalize = (ref: string) => ref.replace(/[\s\-]/g, '').toUpperCase();
const ENGINE_CODES = ['651', '642', '271', '272'];

async function main() {
  // ── Phase 1 : intégrité des slugs ──────────────────────────────────────────
  const cats = await prisma.category.findMany({
    select: { id: true, name: true, slug: true, parentId: true },
    orderBy: [{ parentId: 'asc' }, { id: 'asc' }],
  });

  console.log('\n====== PHASE 1 : TOUS LES SLUGS ======');
  console.log(`Total catégories : ${cats.length}\n`);

  const slugIssues: typeof cats[0][] = [];
  for (const c of cats) {
    const issues: string[] = [];
    if (c.slug.includes('--'))                              issues.push('double-tiret');
    if (c.slug.startsWith('-') || c.slug.endsWith('-'))     issues.push('tiret-bord');
    if (/[bcdfghjklmnpqrstvwxyz]{5,}/i.test(c.slug.replace(/-/g, '')))
                                                             issues.push('consonnes-suspectes');
    if (/\b(tanchit|metteur|rcepteur|tmoin|bute|lastique|botier|dchappement)\b/.test(c.slug))
                                                             issues.push('accent-manquant-connu');
    const oldSlug = slugifyOld(c.name);
    const newSlug = slugifyNew(c.name);
    if (c.slug === oldSlug && oldSlug !== newSlug)           issues.push('apostrophe-non-corrigee');
    if (c.slug !== oldSlug && c.slug !== newSlug)            issues.push('slug-manuel-divergent');

    const indent = c.parentId ? '  └─ ' : '';
    console.log(`[${String(c.id).padStart(3)}] ${indent}${c.name.padEnd(55)} slug="${c.slug}"${issues.length ? '  ⚠️  ' + issues.join(', ') : ''}`);
    if (issues.length) slugIssues.push(c);
  }

  console.log(`\n── Récapitulatif anomalies (${slugIssues.length}) ──`);
  if (slugIssues.length === 0) {
    console.log('  ✅ Aucune anomalie');
  } else {
    for (const c of slugIssues) {
      const oldSlug = slugifyOld(c.name);
      const newSlug = slugifyNew(c.name);
      console.log(`  [id=${c.id}] "${c.name}"`);
      console.log(`    actuel  : ${c.slug}`);
      console.log(`    slugify : ${newSlug}`);
      console.log(`    old     : ${oldSlug}`);
    }
  }

  // ── Phase 3 : Produits avec refs moteur à risque ───────────────────────────
  console.log('\n====== PHASE 3 : ANALYSE REFS MOTEUR EN STOCK ======');

  const products = await prisma.product.findMany({
    select: { id: true, sku: true, code: true, title: true, crossCode: true },
    where: { OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
  });
  console.log(`Produits en stock : ${products.length}`);

  // 3a – Refs avec code moteur en MILIEU de chaîne (faux positif pré-fix)
  const falsePosBefore: Array<{ id: number; title: string; ref: string; ec: string; pos: number }> = [];
  // 3b – Refs avec code moteur ancré en tête (vrais OEM moteur, détectés correctement)
  const trueAnchored: Array<{ id: number; title: string; ref: string; ec: string }> = [];

  for (const p of products) {
    const rawRefs = [
      p.sku,
      p.code,
      ...(p.crossCode?.split(/[,\r\n]+/).map(r => r.trim().replace(/^[A-Z][A-Z\s\.\+\-]*:\s*/, '')) ?? []),
    ].filter(Boolean) as string[];

    for (const raw of rawRefs) {
      const n = normalize(raw);

      // Code ancré : premier match /^A?(\d{3})/
      const anchored = n.match(/^A?(\d{3})/)?.[1] ?? null;
      if (anchored && ENGINE_CODES.includes(anchored)) {
        trueAnchored.push({ id: p.id, title: p.title?.slice(0, 50) ?? '', ref: n, ec: anchored });
        continue;
      }

      // Code en milieu : aucun ancrage → faux positif avec l'ancienne logique
      for (const ec of ENGINE_CODES) {
        const idx = n.indexOf(ec);
        if (idx > 0) {
          falsePosBefore.push({ id: p.id, title: p.title?.slice(0, 50) ?? '', ref: n, ec, pos: idx });
          break;
        }
      }
    }
  }

  console.log(`\n3a – Refs avec code moteur EN MILIEU (auraient causé faux positif avant fix) : ${falsePosBefore.length}`);
  if (falsePosBefore.length > 0) {
    console.log('   Exemples (max 30):');
    falsePosBefore.slice(0, 30).forEach(r => {
      console.log(`   [id=${r.id}] "${r.title}" | ref="${r.ref}" → "${r.ec}" @ pos ${r.pos}`);
    });
  }

  console.log(`\n3b – Refs avec code moteur ancré en tête (correctement détectés) : ${trueAnchored.length}`);
  const byEc = ENGINE_CODES.reduce((a, ec) => {
    a[ec] = trueAnchored.filter(r => r.ec === ec).length;
    return a;
  }, {} as Record<string, number>);
  console.log('   Par famille :', JSON.stringify(byEc));
  if (trueAnchored.length > 0) {
    console.log('   Exemples (max 10 par famille):');
    for (const ec of ENGINE_CODES) {
      const ex = trueAnchored.filter(r => r.ec === ec).slice(0, 10);
      ex.forEach(r => console.log(`   [${ec}] id=${r.id} ref="${r.ref}" | ${r.title}`));
    }
  }

  // 3c – Régression BRECK spécifique (9064210400)
  console.log('\n3c – Régression BRECK 291920070300:');
  const breck = products.find(p => p.code === '291920070300' || p.sku === '291920070300');
  if (breck) {
    const rawRefs = [
      breck.sku,
      breck.code,
      ...(breck.crossCode?.split(/[,\r\n]+/).map(r => r.trim().replace(/^[A-Z][A-Z\s\.\+\-]*:\s*/, '')) ?? []),
    ].filter(Boolean) as string[];
    const normed = rawRefs.map(normalize);
    console.log('   refs normalisées:', normed);
    normed.forEach(n => {
      const anchored = n.match(/^A?(\d{3})/)?.[1] ?? '(aucun)';
      const midMatches = ENGINE_CODES.filter(ec => n.indexOf(ec) > 0);
      console.log(`   "${n}" → ancré="${anchored}" milieu=[${midMatches.join(',')}]`);
    });
  } else {
    console.log('   ⚠️  BRECK 291920070300 non trouvé en stock');
  }

  await prisma.$disconnect();
  console.log('\n====== AUDIT TERMINÉ ======\n');
}

main().catch(e => { console.error(e); process.exit(1); });
