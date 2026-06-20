/**
 * Migration : recatégorisation des produits Shafer (categoryId=143)
 *
 * Mapping validé le 2026-06-20 :
 *   - SX*         → 36  (filtres-air)
 *   - SH*, DSF*   → 71  (roulement-de-roue)
 *   - SAK*, SA*, ECO*, LKK*, SKK* → 37 (filtre-d-habitacle)
 *   - FM*, FE*, FC*, LPG*, PL*   → 38 (filtres-carburant)
 *   - FOE*, FOM*  → 39  (filtres-huiles)
 *   - SM*         → 74  (joints-rotule)
 *   - SB*         → 49  (plaquettes-de-frein)
 *   - GP*         → 58  (courroie-accessoire / tendeurs)
 *   - AT*         → 68  (filtre-transmission-auto)
 *   - FL12, FL24, FL12C → 57 (courroie-de-distribution)
 *   - SD* (46 produits) → mapping individuel (41/43/127/130)
 *   - SCB*, SL*, SOP*, et résidus → inchangés (revue manuelle)
 *
 * Usage : NODE_TLS_REJECT_UNAUTHORIZED=0 DATABASE_URL=<prod_url> npx tsx scripts/migrate-shafer-categories.ts
 * Ajouter --dry-run pour simuler sans écriture.
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma  = new PrismaClient({ adapter });

const DRY_RUN = process.argv.includes('--dry-run');

function shaferCode(title: string): string {
  return title.replace(/ ?[-–] ?[Ss]ha[fä]er.*$/i, '').trim();
}

// ── SD mapping individuel (confirmé via catalogue MANNOL + recherches web) ──
const SD_MAP: Record<string, number> = {
  SD10: 127, SD11: 41,  SD12: 41,  SD14: 127, SD15: 127,
  SD16: 127, SD17: 127, SD18: 127, SD19: 130, SD20: 127,
  SD21: 127, SD22: 127, SD23: 130, SD24: 127, SD25: 127,
  SD26: 130, SD27: 130, SD28: 130, SD29: 130, SD30: 127,
  SD30_S: 127, SD31: 130, SD32: 43,  SD33: 127, SD34: 127,
  SD35: 43,  SD36: 43,  SD40: 127, SD40_Size_M: 127,
  SD40_Smart_Size_L: 127, SD45: 127, SD50: 130, SD55: 127,
  SD60: 127, SD65: 127, SD70: 130, SD75: 127, SD101: 127,
  SD102: 127, SD103: 127, SD104: 127, SD105: 127, SD106: 127,
  SD107: 127, SD108: 127, SD109: 127,
};

// ── Produits non-SCB décodés lors de la revue manuelle ──────────────────────
const EXACT_MAP: Record<string, number> = {
  ...SD_MAP,
  FL12:  57, FL24: 57, FL12C: 57,     // kit courroie distribution (MANN TB prefix)
  'LKK72/S':  37,                       // filtre habitacle charbon actif (MANN CUK)
  'SKK116/S': 37, 'SKK165/S': 37,      // filtre habitacle charbon actif (MANN CUK / MAHLE LKK)
  'PL270X/420X-2': 38,                  // filtre carburant (HENGST H...WK)
};

function getCategoryId(code: string): number | null {
  // 1. Exact match (SD*, FL*, LKK*, SKK*, PL*)
  if (code in EXACT_MAP) return EXACT_MAP[code];

  // 2. Prefix-based (longest prefix first)
  if (/^SAK/i.test(code))      return 37;
  if (/^SXTOCAM/i.test(code))  return 36;
  if (/^SXPAH/i.test(code))    return 36;
  if (/^SXVW/i.test(code))     return 36;
  if (/^SXM/i.test(code))      return 36;
  if (/^SXT/i.test(code))      return 36;
  if (/^SXA/i.test(code))      return 36;
  if (/^SXS/i.test(code))      return 36;
  if (/^SXJ/i.test(code))      return 36;
  if (/^SXE/i.test(code))      return 36;
  if (/^SXX/i.test(code))      return 36;
  if (/^SX/i.test(code))       return 36;  // filtre à air
  if (/^SH/i.test(code))       return 71;  // roulement de roue
  if (/^SAKH/i.test(code))     return 37;
  if (/^SAKLR/i.test(code))    return 37;
  if (/^SAKM/i.test(code))     return 37;
  if (/^SAKT/i.test(code))     return 37;
  if (/^SAJ/i.test(code))      return 37;
  if (/^SAT/i.test(code))      return 37;
  if (/^SAM/i.test(code))      return 37;
  if (/^SA/i.test(code))       return 37;  // filtre d'habitacle
  if (/^SMSET/i.test(code))    return 74;
  if (/^SM/i.test(code))       return 74;  // rotules
  if (/^SB/i.test(code))       return 49;  // plaquettes de frein
  if (/^FOE/i.test(code))      return 39;  // filtre à huile
  if (/^FOM/i.test(code))      return 39;  // filtre à huile
  if (/^FMH/i.test(code))      return 38;
  if (/^FM/i.test(code))       return 38;  // filtre à carburant
  if (/^FEPU/i.test(code))     return 38;
  if (/^FE/i.test(code))       return 38;  // filtre à carburant
  if (/^FC/i.test(code))       return 38;  // filtre à carburant
  if (/^GP/i.test(code))       return 58;  // tendeurs / courroie accessoire
  if (/^ATTEK/i.test(code))    return 68;
  if (/^ATFT/i.test(code))     return 68;
  if (/^AT/i.test(code))       return 68;  // filtre transmission auto
  if (/^ECO/i.test(code))      return 37;  // filtre d'habitacle
  if (/^DSF/i.test(code))      return 71;  // roulement de roue
  if (/^LPG/i.test(code))      return 38;  // filtre carburant GPL

  return null; // → revue manuelle (SCB, SL, SOP, et résidus)
}

const CAT_NAMES: Record<number, string> = {
  36: 'filtres-air',                        37: 'filtre-d-habitacle',
  38: 'filtres-carburant',                  39: 'filtres-huiles',
  41: 'lubrifiants-moteurs',                43: 'liquide-de-refroidissement',
  49: 'plaquettes-de-frein',                57: 'courroie-de-distribution',
  58: 'composants-et-courroie-accessoire',  68: 'filtre-de-transmission-automatique',
  71: 'roulement-de-roue-et-moyeu-de-roue', 74: 'joints-rotule-et-composants-associs',
  127: 'oil-additives',                     130: 'nettoyant-et-absorbant',
};

async function main() {
  console.log(`\n══ Migration Shafer categoryId=143 ${DRY_RUN ? '[DRY-RUN]' : '[LIVE]'} ══\n`);

  const all = await prisma.product.findMany({
    where: { categoryId: 143, isActive: true },
    select: { id: true, title: true },
  });
  console.log(`Produits actifs dans categoryId=143 : ${all.length}\n`);

  // Group by target categoryId
  const groups = new Map<number, number[]>();   // catId → [productId...]
  const manual: { id: number; code: string }[] = [];

  for (const p of all) {
    const code  = shaferCode(p.title);
    const catId = getCategoryId(code);
    if (catId === null) { manual.push({ id: p.id, code }); continue; }
    if (!groups.has(catId)) groups.set(catId, []);
    groups.get(catId)!.push(p.id);
  }

  // Show plan
  const sortedGroups = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  let totalToUpdate = 0;
  for (const [catId, ids] of sortedGroups) {
    totalToUpdate += ids.length;
    console.log(`  catId=${catId} (${CAT_NAMES[catId] ?? '?'}) : ${ids.length} produits`);
  }
  console.log(`\n  Total à migrer : ${totalToUpdate}`);
  console.log(`  Revue manuelle : ${manual.length}`);
  console.log(`  Contrôle       : ${totalToUpdate + manual.length} / ${all.length}\n`);

  if (DRY_RUN) {
    console.log('[DRY-RUN] Aucune écriture. Relancer sans --dry-run pour appliquer.\n');
    if (manual.length > 0) {
      console.log('Produits en revue manuelle :');
      for (const m of manual) console.log(`  [id=${m.id}] ${m.code}`);
    }
    return;
  }

  // Execute migrations
  console.log('Exécution des UPDATE...\n');
  for (const [catId, ids] of sortedGroups) {
    const result = await prisma.product.updateMany({
      where: { id: { in: ids }, categoryId: 143 },
      data:  { categoryId: catId },
    });
    console.log(`  catId=${catId} : ${result.count} produits mis à jour`);
  }

  // Final verification
  const remaining = await prisma.product.count({ where: { categoryId: 143 } });
  console.log(`\n══ Vérification finale ══`);
  console.log(`  Produits restants dans categoryId=143 : ${remaining}`);
  console.log(`  Attendu (revue manuelle)               : ${manual.length}`);
  console.log(remaining === manual.length ? '  ✅ Cohérent' : '  ❌ INCOHÉRENT — vérifier');

  if (manual.length > 0) {
    console.log('\nProduits restants (revue manuelle) :');
    for (const m of manual) console.log(`  [id=${m.id}] ${m.code}`);
  }
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
