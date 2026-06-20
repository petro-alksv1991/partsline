import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });

// MANN-FILTER and KNECHT ref prefixes → part type
// MANN: W/HU/OC = oil filter, C/LB = air filter, CU = cabin filter, WK/P = fuel filter
// KNECHT: W/OX = oil filter, LX = air filter, LA/CU = cabin filter, KX = fuel filter
// FAG: bearing prefixes are positional (619xx = deep groove, etc.) — not useful for category
// VAICO V = generic parts
// From Shafer catalog knowledge:
//   SX = shock absorber / suspension (Stoßdämpfer Xe-?)
//   SH = silent bloc / bushing (Silentblock Hülse?)
//   SAK = suspension assembly kit
//   SA = silent bloc arm?
//   SM = motor mount? (Support Moteur?)
//   FOE = oil filter? (Filter Öl Einzel?)
//   FM = ... ?
//   SB = stabilizer bar / bushing
//   FE = fuel filter (Filter Essence?)
//   FOM = ? 
//   GP = ... ?
//   AT = ... ?
//   SCB = ?
//   FC = cabin filter (Filtre Cabine?)
//   SD = shock absorber?

// Let's be data-driven: decode by looking at what MANN/KNECHT refs appear per prefix
function shaferCode(title: string): string {
  return title.replace(/ ?[-–] ?[Ss]ha[fä]er.*$/i, '').trim();
}

// Known MANN/KNECHT/HENGST part type from ref prefix
function decodeMannRef(brand: string, ref: string): string | null {
  const r = ref.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (brand === 'MANN-FILTER' || brand === 'KNECHT') {
    if (/^(W|HU|OC|OX|FO)\d/.test(r)) return 'filtre-huile';
    if (/^(C|LB|LX)\d/.test(r)) return 'filtre-air';
    if (/^(CU|LA)\d/.test(r)) return 'filtre-cabine';
    if (/^(WK|P)\d/.test(r)) return 'filtre-carburant';
  }
  if (brand === 'HENGST FILTER' || brand === 'HENGST') {
    if (/^E\d+H/.test(r)) return 'filtre-huile';
    if (/^E\d+L/.test(r)) return 'filtre-air';
    if (/^E\d+W/.test(r)) return 'filtre-cabine'; // habitacle
    if (/^E\d+KP/.test(r)) return 'filtre-carburant';
  }
  return null;
}

// Decode via crossCode → look for FAG/SKF bearing refs
function isBearingBrand(brand: string): boolean {
  return ['FAG', 'SKF', 'SNR', 'INA', 'NSK', 'KOYO', 'NTN'].includes(brand);
}
// Decode via VAICO/FEBI refs — generic suspension/engine parts
// Decode via VALEO refs — clutch, electrical, HVAC
function isHVACBrand(brand: string): boolean {
  return ['NISSENS', 'MAHLE', 'DELPHI', 'DENSO', 'VALEO', 'NRF'].includes(brand);
}
function isBrakeBrand(brand: string): boolean {
  return ['BREMBO', 'TRW', 'TEXTAR', 'FERODO', 'PAGID', 'ATE', 'JURID', 'BOSCH'].includes(brand);
}

async function main() {
  const all = await prisma.product.findMany({
    where: { categoryId: 143, isActive: true },
    select: { id: true, title: true, code: true, crossCode: true },
  });

  // For each prefix, collect decoded categories
  const prefixCategory: Record<string, Record<string, number>> = {};
  const prefixBrandSignals: Record<string, Record<string, number>> = {};

  for (const p of all) {
    const sc = shaferCode(p.title);
    const m = sc.match(/^([A-Za-z]+)/);
    if (!m) continue;
    const pre = m[1].toUpperCase();
    if (!prefixCategory[pre]) prefixCategory[pre] = {};
    if (!prefixBrandSignals[pre]) prefixBrandSignals[pre] = {};

    if (!p.crossCode) continue;
    for (const line of p.crossCode.split(/[\r\n]+/)) {
      const colon = line.indexOf(':');
      if (colon < 2) continue;
      const brand = line.slice(0, colon).trim().toUpperCase();
      const ref = line.slice(colon + 1).trim();

      const decoded = decodeMannRef(brand, ref);
      if (decoded) {
        prefixCategory[pre][decoded] = (prefixCategory[pre][decoded] ?? 0) + 1;
        continue;
      }
      if (isBearingBrand(brand)) {
        prefixCategory[pre]['roulement/suspension'] = (prefixCategory[pre]['roulement/suspension'] ?? 0) + 1;
        prefixBrandSignals[pre][brand] = (prefixBrandSignals[pre][brand] ?? 0) + 1;
        continue;
      }
      if (isBrakeBrand(brand)) {
        prefixCategory[pre]['freinage'] = (prefixCategory[pre]['freinage'] ?? 0) + 1;
        prefixBrandSignals[pre][brand] = (prefixBrandSignals[pre][brand] ?? 0) + 1;
        continue;
      }
      if (isHVACBrand(brand)) {
        prefixCategory[pre]['climatisation/électricité'] = (prefixCategory[pre]['climatisation/électricité'] ?? 0) + 1;
        prefixBrandSignals[pre][brand] = (prefixBrandSignals[pre][brand] ?? 0) + 1;
      }
    }
  }

  console.log('\n══ DÉCODAGE CATÉGORIE PAR PRÉFIXE SHAFER ══');
  const mainPrefixes = ['SX','SH','SA','SAK','SM','FOE','FM','SB','FE','FOM','GP','AT','SCB','FC','SD','ECO','LPG','DSF'];
  for (const pre of mainPrefixes) {
    const cats = prefixCategory[pre] ?? {};
    const total = Object.values(cats).reduce((a, b) => a + b, 0);
    const dominant = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const signals = Object.entries(prefixBrandSignals[pre] ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k}:${v}`).join(', ');
    const cnt = all.filter(p => { const sc = shaferCode(p.title); return sc.match(new RegExp('^' + pre + '[^A-Za-z]')) || sc.startsWith(pre); }).length;
    console.log(`  ${pre.padEnd(6)} (${cnt}) → signals: [${dominant.map(([k,v]) => `${k}:${v}`).join(', ')}] brands:[${signals}]`);
  }

  // Now do the reverse lookup: cross-ref non-Shafer products that reference Shafer codes
  // and use THEIR category to decode
  console.log('\n══ REVERSE LOOKUP — inférence par crossCode (via non-Shafer produits) ══');
  // Take a sample of Shafer codes per prefix
  const byPrefix: Record<string, string[]> = {};
  for (const p of all) {
    const sc = shaferCode(p.title);
    const m = sc.match(/^([A-Za-z]+)/);
    if (!m) continue;
    const pre = m[1].toUpperCase();
    if (!byPrefix[pre]) byPrefix[pre] = [];
    if (byPrefix[pre].length < 5) byPrefix[pre].push(sc);
  }

  const categoryNames: Record<number, string> = {
    36: 'filtres-air', 37: 'filtre-habitacle', 38: 'filtres-carburant', 39: 'filtres-huiles',
    49: 'plaquettes-frein', 50: 'disques-frein', 51: 'etrier-frein', 52: 'capteur-abs',
    57: 'courroie-distribution', 58: 'courroie-accessoire', 59: 'pompe-eau', 60: 'thermostat',
    71: 'roulement-roue', 72: 'suspension', 73: 'barre-stab', 74: 'rotules',
    76: 'silentbloc', 77: 'bras-suspension', 80: 'climatisation', 81: 'compresseur-clim',
    83: 'pulseur-air', 84: 'condenseur', 86: 'electricite', 87: 'alternateur',
    88: 'demarreur', 89: 'batterie', 90: 'moteur', 91: 'direction',
    93: 'joints-moteur', 94: 'arbres-transmission', 95: 'injecteur',
    102: 'support-moteur', 110: 'joint-queue-soupape', 111: 'joint-cache-culbuteurs',
    114: 'soufflet-cardan', 115: 'amortissement', 116: 'amortisseur',
    117: 'ressort-amortisseur', 118: 'coupelle-amortisseur', 119: 'kit-protection-amortisseur',
    75: 'composants-direction', 97: 'frein-stationnement', 78: 'cardan', 79: 'joints-homocinetiques',
    67: 'kit-vidange-auto', 68: 'filtre-transmission-auto', 103: 'botier-filtre-huile',
  };

  for (const pre of mainPrefixes.slice(0, 12)) {
    const codes = byPrefix[pre] ?? [];
    if (codes.length === 0) continue;
    const found = await prisma.product.findMany({
      where: {
        categoryId: { not: 143 },
        isActive: true,
        crossCode: { not: null },
        OR: codes.map(c => ({ crossCode: { contains: `:${c}`, mode: 'insensitive' as const } })),
      },
      select: { categoryId: true, title: true },
      take: 20,
    });
    const catTally: Record<number, number> = {};
    for (const f of found) if (f.categoryId) catTally[f.categoryId] = (catTally[f.categoryId] ?? 0) + 1;
    const sorted = Object.entries(catTally).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const summary = sorted.map(([cid, n]) => `${categoryNames[Number(cid)] ?? `id=${cid}`}×${n}`).join(', ');
    console.log(`  ${pre.padEnd(6)} (codes: ${codes.join(', ')}) → ${summary || '(aucun match)'}`);
  }

  // Also: look at the actual Shafer website catalog structure if crossCode has a pattern
  // For GP prefix — let's show a few examples
  console.log('\n══ EXEMPLES PAR PRÉFIXE (code + 3 premières lignes crossCode) ══');
  for (const pre of mainPrefixes) {
    const examples = all.filter(p => shaferCode(p.title).match(new RegExp('^' + pre + '[^A-Za-z]'))).slice(0, 2);
    if (examples.length === 0) continue;
    console.log(`\n  [${pre}]:`);
    for (const e of examples) {
      const cc = (e.crossCode ?? '').split(/[\r\n]+/).filter(Boolean).slice(0, 5);
      console.log(`    ${shaferCode(e.title)}`);
      for (const l of cc) console.log(`      ${l}`);
    }
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
