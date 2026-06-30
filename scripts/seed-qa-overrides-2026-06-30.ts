/**
 * Applique les 29 ProductKtypeOverride status='incompatible' issus de la validation QA
 * 2026-06-30 (cf. docs/full-qa-report.md § correctif A) — faux positifs structurels
 * « multi-fit » : produit affiché via 1-2 réfs OE partagées, n° d'article NON lié au
 * véhicule (prouvé searchType=0). Idempotent (upsert sur [productId,kTypeNumber]).
 * Lecture/écriture DB. Usage : DATABASE_URL=<prod> npx tsx scripts/seed-qa-overrides-2026-06-30.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, KtypeOverrideStatus } from '@prisma/client';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
// pg récent traite sslmode=require comme verify-full → retirer le param, TLS via l'option adapter.
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });

// [productId, kTypeNumber, réf(s) OE à l'origine du faux match, libellé catégorie]
const OVERRIDES: Array<[number, number, string, string]> = [
  [42,   59067,  '8K0407505R',            'bras-de-suspension'],
  [73,   59067,  '5N0407152',             'bras-de-suspension'],
  [76,   59067,  '5N0407151',             'bras-de-suspension'],
  [73,   106635, '5N0407152',             'bras-de-suspension'],
  [76,   106635, '5N0407151',             'bras-de-suspension'],
  [73,   128181, '5N0407152',             'bras-de-suspension'],
  [76,   128181, '5N0407151',             'bras-de-suspension'],
  [278,  132326, '4F0407151A,4F0407151',  'bras-de-suspension'],
  [45,   32870,  '4F0422831',             'composants-de-direction'],
  [45,   15965,  '4F0422831',             'composants-de-direction'],
  [45,   59067,  '4F0422831',             'composants-de-direction'],
  [45,   106635, '4F0422831',             'composants-de-direction'],
  [45,   128181, '4F0422831',             'composants-de-direction'],
  [82,   23383,  '3812F4',                'composants-de-direction'],
  [45,   31537,  '4F0422831',             'composants-de-direction'],
  [4913, 32870,  '2D0411041A,9013230285', 'barre-stabilisatrice'],
  [4913, 119579, '2D0411041A,9013230285', 'barre-stabilisatrice'],
  [4913, 15965,  '2D0411041A,9013230285', 'barre-stabilisatrice'],
  [4717, 117840, '508778',                'barre-stabilisatrice'],
  [4717, 31537,  '508778',                'barre-stabilisatrice'],
  [4911, 7069,   '2D0411052',             'barre-stabilisatrice'],
  [4717, 132326, '9809045780',            'barre-stabilisatrice'],
  [4827, 3741,   '546180002R',            'barre-stabilisatrice'],
  [4845, 3741,   '546180002R',            'barre-stabilisatrice'],
  [5025, 733,    '517857,9670239580',     'barre-stabilisatrice'],
  [60,   23383,  '9803434080,3637430',    'joints-rotule'],
  [425,  59067,  '1K0407272EK,1K0407272RR','cardan'],
  [5017, 32870,  'SU001A3049',            'culbuteur'],
  [5017, 119579, 'SU001A3049',            'culbuteur'],
];

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE ⚠' : 'PROD'} — application de ${OVERRIDES.length} overrides 'incompatible' (QA 2026-06-30)`);
  const before = await prisma.productKtypeOverride.count({ where: { status: KtypeOverrideStatus.incompatible } });

  let created = 0, updated = 0, skippedMissing = 0;
  for (const [productId, kTypeNumber, ref, slug] of OVERRIDES) {
    // Garde-fou : le produit doit exister (FK) — sinon on saute en le signalant.
    const prod = await prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
    if (!prod) { console.log(`  ✗ produit ${productId} introuvable → ignoré`); skippedMissing++; continue; }

    const note = `QA 2026-06-30 faux positif multi-fit (${slug}) — réf partagée ${ref} non liée au véhicule (searchType=0)`;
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
