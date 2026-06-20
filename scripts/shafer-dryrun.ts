import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });
function sc(t: string) { return t.replace(/ ?[-–] ?[Ss]ha[fä]er.*$/i, '').trim(); }

// ── SD mapping (confirmed via MANNOL catalog + web searches) ────────────────
const SD_MAP: Record<string, number> = {
  'SD10': 127, 'SD11': 41,  'SD12': 41,  'SD14': 127, 'SD15': 127,
  'SD16': 127, 'SD17': 127, 'SD18': 127, 'SD19': 130, 'SD20': 127,
  'SD21': 127, 'SD22': 127, 'SD23': 130, 'SD24': 127, 'SD25': 127,
  'SD26': 130, 'SD27': 130, 'SD28': 130, 'SD29': 130, 'SD30': 127,
  'SD30_S': 127, 'SD31': 130, 'SD32': 43,  'SD33': 127, 'SD34': 127,
  'SD35': 43,  'SD36': 43,  'SD40': 127, 'SD40_Size_M': 127,
  'SD40_Smart_Size_L': 127, 'SD45': 127, 'SD50': 130, 'SD55': 127,
  'SD60': 127, 'SD65': 127, 'SD70': 130, 'SD75': 127, 'SD101': 127,
  'SD102': 127, 'SD103': 127, 'SD104': 127, 'SD105': 127, 'SD106': 127,
  'SD107': 127, 'SD108': 127, 'SD109': 127,
};

// ── Prefix → categoryId mapping ─────────────────────────────────────────────
function getCategoryId(code: string): number {
  // Exact SD match first
  if (code in SD_MAP) return SD_MAP[code];

  // Prefix-based mapping (order matters: longer prefixes first)
  if (/^SAK/i.test(code))  return 37;  // filtre habitacle (charbon actif)
  if (/^SXM/i.test(code))  return 36;  // SX variants → filtre air
  if (/^SXT/i.test(code))  return 36;
  if (/^SXA/i.test(code))  return 36;
  if (/^SXS/i.test(code))  return 36;
  if (/^SXJ/i.test(code))  return 36;
  if (/^SXE/i.test(code))  return 36;
  if (/^SXX/i.test(code))  return 36;
  if (/^SXVW/i.test(code)) return 36;
  if (/^SXPAH/i.test(code))return 36;
  if (/^SXTOCAM/i.test(code)) return 36;
  if (/^SX/i.test(code))   return 36;  // filtre air
  if (/^SH/i.test(code))   return 71;  // roulement de roue
  if (/^SA/i.test(code))   return 37;  // filtre habitacle (includes SAJ, SAT, SAM, SAKH, SAKLR, SAKM, SAKT, etc.)
  if (/^SM/i.test(code))   return 74;  // rotules
  if (/^SB/i.test(code))   return 49;  // plaquettes frein
  if (/^FOE/i.test(code))  return 39;  // filtre huile
  if (/^FOM/i.test(code))  return 39;  // filtre huile
  if (/^FM/i.test(code))   return 38;  // filtre carburant (includes FMH)
  if (/^FE/i.test(code))   return 38;  // filtre carburant (includes FEPU)
  if (/^FC/i.test(code))   return 38;  // filtre carburant
  if (/^GP/i.test(code))   return 58;  // courroie accessoire / tendeur
  if (/^AT/i.test(code))   return 68;  // filtre transmission auto (includes ATTEK, ATFT)
  if (/^ECO/i.test(code))  return 37;  // filtre habitacle
  if (/^DSF/i.test(code))  return 71;  // roulement
  if (/^LPG/i.test(code))  return 38;  // filtre carburant GPL
  if (/^SCB/i.test(code))  return -1;  // MANUEL
  if (/^SD/i.test(code))   return -1;  // handled above, shouldn't reach here
  if (/^SKK/i.test(code))  return -1;  // MANUEL
  if (/^FL/i.test(code))   return -1;  // MANUEL
  if (/^LKK/i.test(code))  return -1;  // MANUEL
  if (/^PL/i.test(code))   return -1;  // MANUEL
  if (/^SL/i.test(code))   return -1;  // MANUEL
  if (/^SOP/i.test(code))  return -1;  // MANUEL

  return -1; // catch-all → MANUEL
}

const CAT_NAMES: Record<number, string> = {
  36: 'filtres-air (Filtre à air)',
  37: 'filtre-d-habitacle (Filtre d\'habitacle)',
  38: 'filtres-carburant (Filtre à carburant)',
  39: 'filtres-huiles (Filtre à huile)',
  41: 'lubrifiants-moteurs (Huiles moteur)',
  43: 'liquide-de-refroidissement (Antigel/Liquide refroid.)',
  44: 'liquides-de-transmission',
  49: 'plaquettes-de-frein (Plaquettes de frein)',
  58: 'composants-et-courroie-accessoire (Tendeurs/Poulies)',
  68: 'filtre-de-transmission-automatique (Filtre BVA)',
  71: 'roulement-de-roue-et-moyeu-de-roue (Roulement de roue)',
  74: 'joints-rotule-et-composants-associs (Rotules)',
  127: 'oil-additives (Additifs & Chimie atelier)',
  130: 'nettoyant-et-absorbant (Nettoyants & Sprays)',
  [-1 as any]: '⚠️  REVUE MANUELLE',
};

async function main() {
  const all = await prisma.product.findMany({
    where: { categoryId: 143, isActive: true },
    select: { id: true, title: true, code: true },
  });

  // Build migration plan
  const groups = new Map<number, { catName: string; codes: string[] }>();
  const manual: { id: number; code: string }[] = [];

  for (const p of all) {
    const code = sc(p.title);
    const catId = getCategoryId(code);

    if (catId === -1) {
      manual.push({ id: p.id, code });
      continue;
    }

    if (!groups.has(catId)) {
      groups.set(catId, { catName: CAT_NAMES[catId] ?? `id=${catId}`, codes: [] });
    }
    groups.get(catId)!.codes.push(code);
  }

  console.log('\n══════════════════════════════════════════════════════════════');
  console.log(' DRY-RUN — Migration Shafer (categoryId=143 → catégories réelles)');
  console.log('══════════════════════════════════════════════════════════════\n');
  console.log(' AVANT : 3461 produits dans categoryId=143 (Shafer — catégorie marque)');
  console.log(' APRÈS  (regroupé par catégorie cible) :\n');

  // Sort by count desc
  const sortedGroups = [...groups.entries()].sort((a, b) => b[1].codes.length - a[1].codes.length);
  let totalMapped = 0;
  for (const [catId, { catName, codes }] of sortedGroups) {
    totalMapped += codes.length;
    // Show first 5 example codes
    const examples = [...new Set(codes)].slice(0, 5).join(', ');
    console.log(`  catId=${String(catId).padEnd(3)} │ ${String(codes.length).padStart(4)} produits │ ${catName}`);
    console.log(`           │             │ ex: ${examples}`);
  }

  console.log(`\n  ──────────────────────────────────────────────────────────`);
  console.log(`  TOTAL MAPPÉ   : ${totalMapped} produits`);
  console.log(`  REVUE MANUELLE: ${manual.length} produits\n`);

  if (manual.length > 0) {
    console.log('  Produits en REVUE MANUELLE :');
    for (const m of manual) {
      console.log(`    [id=${m.id}] ${m.code}`);
    }
  }

  // Verify SD coverage
  const sdProducts = all.filter(p => sc(p.title).match(/^SD[^A-Za-z]/));
  const sdMapped = sdProducts.filter(p => getCategoryId(sc(p.title)) !== -1).length;
  console.log(`\n  SD coverage: ${sdMapped}/${sdProducts.length} mappés`);

  // Cross-check: sum should equal 3461
  console.log(`  Contrôle : ${totalMapped} mappés + ${manual.length} manuels = ${totalMapped + manual.length} (attendu: ${all.length})`);
}
main().catch(console.error).finally(() => prisma.$disconnect());
