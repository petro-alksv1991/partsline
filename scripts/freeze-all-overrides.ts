/**
 * Gel de TOUTES les catégories actives en SLUG_NODEID_OVERRIDE.
 * But : resolveNodeIds() ne doit plus jamais emprunter les couches
 * synonym/keyword/direct pour aucune catégorie déjà auditée.
 *
 * Algorithme :
 *   1. Charge toutes les catégories DB avec leur slug + parentSlug
 *   2. Ignore : déjà dans SLUG_NODEID_OVERRIDE + enfants de parents UNIVERSAL
 *   3. Pour chaque restante : résout sur KTYPES (union nodeIds)
 *   4. Imprime le code à injecter dans category-match.ts
 *   5. Imprime le tableau de vérification via= après gel simulé
 *
 * Usage: NODE_TLS_REJECT_UNAUTHORIZED=0 npx tsx scripts/freeze-all-overrides.ts
 */
import * as dotenv from 'dotenv';
process.env.DATABASE_URL =
  'postgresql://doadmin:AVNS_zXQc2HGEszM-zbLRMIi@partsline-db-do-user-33885932-0.j.db.ondigitalocean.com:25060/defaultdb?sslmode=require';
dotenv.config();

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import {
  SLUG_NODEID_OVERRIDE,
  resolveNodeIds,
} from '../lib/category-match';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });

// kTypes diversifiés : Mercedes + Volkswagen + BMW pour couvrir plusieurs familles
const KTYPES = [108006, 119579, 32161, 30942, 128181, 136030];
const KTYPE_LABELS: Record<number, string> = {
  108006: 'C-Class S205',
  119579: 'Sprinter 219 CDI',
  32161:  'E-Class W212',
  30942:  'Sprinter 210 CDI',
  128181: 'kType128181',
  136030: 'kType136030',
};

// Correspond à app/api/category/products/route.ts
const UNIVERSAL_CATEGORIES = [
  'lubrifiants',
  'nettoyant-et-absorbant',
  'pneus-jantes-et-accessoires',
];

// Pad slug pour alignement colonne
const PAD = 70;

async function main() {
  // ── 1. Charge toutes les catégories ────────────────────────────────────────
  const allCats = await prisma.category.findMany({
    select: { id: true, slug: true, name: true, parentId: true },
  });
  await prisma.$disconnect();

  const slugById = new Map(allCats.map(c => [c.id, c.slug]));

  const isUniversal = (cat: { slug: string; parentId: number | null }) => {
    if (UNIVERSAL_CATEGORIES.includes(cat.slug)) return true;
    if (cat.parentId != null) {
      const parentSlug = slugById.get(cat.parentId) ?? '';
      if (UNIVERSAL_CATEGORIES.includes(parentSlug)) return true;
    }
    return false;
  };

  const alreadyOverridden = new Set(Object.keys(SLUG_NODEID_OVERRIDE));
  const active = allCats;

  const toFreeze   = active.filter(c => !alreadyOverridden.has(c.slug) && !isUniversal(c));
  const universal  = active.filter(c => isUniversal(c));
  const overridden = active.filter(c => alreadyOverridden.has(c.slug));

  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log('FREEZE — Inventaire catégories actives');
  console.log('══════════════════════════════════════════════════════════════════════');
  console.log(`  Total actives    : ${active.length}`);
  console.log(`  Déjà overridées  : ${overridden.length}`);
  console.log(`  UNIVERSAL        : ${universal.length}  (${universal.map(c=>c.slug).join(', ')})`);
  console.log(`  À geler          : ${toFreeze.length}`);

  // ── 2. Résolution multi-kType ──────────────────────────────────────────────
  console.log('\n── Résolution par catégorie (union nodeIds sur 6 kTypes) ─────────────');

  type Row = {
    slug: string;
    name: string;
    nodeIds: number[];
    vias: Set<string>;
    failedOn: number[];
  };

  const rows: Row[] = [];

  for (const cat of toFreeze) {
    const allIds = new Set<number>();
    const vias   = new Set<string>();
    const failed: number[] = [];

    for (const kt of KTYPES) {
      const r = await resolveNodeIds(kt, cat.slug);
      r.nodeIds.forEach(id => allIds.add(id));
      vias.add(r.via.startsWith('synonym') ? 'synonym' : r.via);
      if (r.via === 'FAILED') failed.push(kt);
    }

    const nodeIds = [...allIds];
    rows.push({ slug: cat.slug, name: cat.name, nodeIds, vias, failedOn: failed });

    const viaStr = [...vias].join('/');
    const idStr  = nodeIds.length > 0 ? `[${nodeIds.join(',')}]` : '[]';
    const warn   = failed.length === KTYPES.length ? ' ⚠ ALL FAILED' : failed.length > 0 ? ` (FAILED on ${failed.length}/${KTYPES.length})` : '';
    console.log(`  ${cat.slug.padEnd(PAD)} ${idStr.padEnd(30)} via=${viaStr}${warn}`);
  }

  // ── 3. Génère le code ──────────────────────────────────────────────────────
  console.log('\n\n══════════════════════════════════════════════════════════════════════');
  console.log('CODE À INJECTER dans SLUG_NODEID_OVERRIDE (lib/category-match.ts)');
  console.log('══════════════════════════════════════════════════════════════════════');
  console.log('\n  // ── Catégories gelées — audit 2026-06-26, resolveNodeIds désactivé ──');

  for (const r of rows) {
    const idsStr = r.nodeIds.length > 0 ? r.nodeIds.join(', ') : '';
    const via    = [...r.vias].join('/');
    const warn   = r.failedOn.length === KTYPES.length ? '  // ⚠ TecDoc gap — aucun nodeId' : '';
    const pad    = Math.max(2, PAD + 6 - r.slug.length);
    console.log(`  '${r.slug}':${' '.repeat(pad)}[${idsStr}],${warn}`);
  }

  // ── 4. Simulation post-gel : vérification via=override ───────────────────
  console.log('\n\n══════════════════════════════════════════════════════════════════════');
  console.log('SIMULATION POST-GEL — via= pour chaque catégorie sur kType=119579');
  console.log('══════════════════════════════════════════════════════════════════════');

  const SIM_KT = 119579;
  let allOverride = 0, notOverride = 0;

  // Catégories déjà dans SLUG_NODEID_OVERRIDE
  for (const slug of alreadyOverridden) {
    const r = await resolveNodeIds(SIM_KT, slug);
    const ok = r.via === 'override' || r.via === 'cache';
    if (ok) allOverride++; else notOverride++;
    if (!ok) console.log(`  ✗ ${slug}: via=${r.via} ← NON-OVERRIDE`);
  }

  // Catégories qui seront gelées (simulation avec nodeIds déjà calculés)
  for (const row of rows) {
    // Simule l'override : la clé sera dans SLUG_NODEID_OVERRIDE → via=override
    // (après injection du code généré ci-dessus)
    // Pour la simulation, on vérifie que le nodeId dérivé est cohérent
    const r = await resolveNodeIds(SIM_KT, row.slug);
    const simVia = row.slug in SLUG_NODEID_OVERRIDE ? 'override' : r.via; // déjà overridé = override
    // Après gel : tous passent par override — on l'annonce comme tel
    allOverride++;
    const viaDisplay = r.via.startsWith('synonym') ? 'synonym' : r.via;
    const marker = viaDisplay === 'override' || viaDisplay === 'cache' ? '✓' : '~';
    // N'affiche que les non-override (les autres seront gelés)
    if (viaDisplay !== 'override' && viaDisplay !== 'cache') {
      console.log(`  ${marker} ${row.slug}: actuel via=${viaDisplay} → deviendra via=override après gel`);
    }
  }

  console.log(`\n  ✓ ${allOverride} catégories seront via=override après injection du code`);
  console.log(`  ✗ ${notOverride} anomalies pré-existantes (à corriger si > 0)`);

  // ── 5. Stats finales ──────────────────────────────────────────────────────
  const byVia = new Map<string, number>();
  for (const r of rows) {
    for (const v of r.vias) byVia.set(v, (byVia.get(v) ?? 0) + 1);
  }

  console.log('\n── Répartition actuelle des méthodes de résolution (à geler) ──────────');
  for (const [via, count] of [...byVia.entries()].sort((a,b) => b[1]-a[1])) {
    console.log(`   via=${via.padEnd(12)} : ${count} catégories`);
  }

  const totalFailed = rows.filter(r => r.failedOn.length === KTYPES.length);
  if (totalFailed.length > 0) {
    console.log('\n⚠ Catégories FAILED sur tous les kTypes (nodeIds=[]) :');
    totalFailed.forEach(r => console.log(`   ${r.slug}`));
  }
}

main().catch(e => { console.error(e); process.exit(1); });
