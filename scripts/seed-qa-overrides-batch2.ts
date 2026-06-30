/**
 * Applique les 18 ProductKtypeOverride status='incompatible' issus de la validation QA batch 2
 * (cf. docs/full-qa-report-batch2.md) — MÊME pattern structurel « multi-fit » que le batch 1, sur
 * les nouveaux kTypes (italien, asiatique, utilitaires, AWD re-test) : produit affiché via 1-2 réfs
 * OE partagées, n° d'article NON lié au véhicule (prouvé searchType=0). Idempotent (upsert).
 * Écriture DB. Usage : DATABASE_URL=<prod> npx tsx scripts/seed-qa-overrides-batch2.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, KtypeOverrideStatus } from '@prisma/client';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });

// [productId, kTypeNumber, réf(s) OE à l'origine du faux match, libellé catégorie]
const OVERRIDES: Array<[number, number, string, string]> = [
  [42,   138701, '8K0407505R', 'bras-de-suspension'],
  [73,   138701, '5N0407152',  'bras-de-suspension'],
  [76,   138701, '5N0407151',  'bras-de-suspension'],
  [75,   108851, '3520V2',     'bras-de-suspension'],
  [45,   19977,  '4F0422831',  'composants-de-direction'],
  [45,   55337,  '4F0422831',  'composants-de-direction'],
  [45,   138701, '4F0422831',  'composants-de-direction'],
  [4827, 119852, '546180002R', 'barre-stabilisatrice'],
  [4845, 119852, '546180002R', 'barre-stabilisatrice'],
  [4717, 19050,  '508778',     'barre-stabilisatrice'],
  [4827, 19050,  '546180002R', 'barre-stabilisatrice'],
  [4845, 19050,  '546180002R', 'barre-stabilisatrice'],
  [4942, 11130,  '4419291',    'barre-stabilisatrice'],
  [4846, 11130,  '4419291',    'barre-stabilisatrice'],
  [60,   119852, '352538',     'joints-rotule'],
  [5017, 108006, 'SU001A3049', 'culbuteur'],
  [5017, 55337,  'SU001A3049', 'culbuteur'],
  [4957, 113674, '503370,525431', 'kit-de-protection-d-amortisseur'],
];

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE ⚠' : 'PROD'} — application de ${OVERRIDES.length} overrides 'incompatible' (QA batch 2)`);
  const before = await prisma.productKtypeOverride.count({ where: { status: KtypeOverrideStatus.incompatible } });

  let created = 0, updated = 0, skippedMissing = 0;
  for (const [productId, kTypeNumber, ref, slug] of OVERRIDES) {
    const prod = await prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
    if (!prod) { console.log(`  ✗ produit ${productId} introuvable → ignoré`); skippedMissing++; continue; }

    const note = `QA 2026-06-30 batch2 faux positif multi-fit (${slug}) — réf partagée ${ref} non liée au véhicule (searchType=0)`;
    const existing = await prisma.productKtypeOverride.findUnique({ where: { productId_kTypeNumber: { productId, kTypeNumber } } });
    await prisma.productKtypeOverride.upsert({
      where:  { productId_kTypeNumber: { productId, kTypeNumber } },
      create: { productId, kTypeNumber, status: KtypeOverrideStatus.incompatible, note },
      update: { status: KtypeOverrideStatus.incompatible, note },
    });
    if (existing) { updated++; console.log(`  ↻ MAJ  ${productId} × ${kTypeNumber} (${slug})`); }
    else          { created++; console.log(`  ✓ créé ${productId} × ${kTypeNumber} (${slug})`); }
  }

  const after = await prisma.productKtypeOverride.count({ where: { status: KtypeOverrideStatus.incompatible } });
  console.log(`\nCréés: ${created} | mis à jour: ${updated} | produits manquants: ${skippedMissing}`);
  console.log(`ProductKtypeOverride incompatible — avant: ${before} | après: ${after}`);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
