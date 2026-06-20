import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });
function sc(t: string) { return t.replace(/ ?[-–] ?[Ss]ha[fä]er.*$/i, '').trim(); }

// MANNOL product catalog (ref → {name, type})
// Source: mannol.de product codes
const MANNOL_CATALOG: Record<string, { name: string; type: string }> = {
  '9672': { name: 'Longlife Antifreeze AG13+', type: 'antigel' },
  '9905': { name: 'Energy Combi LL 5W-30', type: 'huile-moteur' },
  '9971': { name: 'Moltech 5W-40', type: 'huile-moteur' },
  '5022': { name: 'Special 10W-40', type: 'huile-moteur' },
  '9913': { name: 'DPF Regenerator (additif FAP)', type: 'additif' },
  '9913-1': { name: 'DPF Regenerator', type: 'additif' },
  '9904': { name: 'Diesel Ester Additiv', type: 'additif' },
  '9901': { name: 'Motor Up (additif moteur)', type: 'additif' },
  '9956': { name: 'Diesel Purge (nettoyant injecteurs)', type: 'additif' },
  '9955': { name: 'Motor Doctor (additif)', type: 'additif' },
  '9985': { name: 'Motor Doctor', type: 'additif' },
  '9900': { name: 'Motor Up', type: 'additif' },
  '9975': { name: 'Hydro Booster (additif direction)', type: 'additif' },
  '9958': { name: 'Automatic Plus ATF Additive', type: 'additif' },
  '7513': { name: 'Defender 15W-40', type: 'huile-moteur' },
  '7715': { name: 'Classic 10W-40', type: 'huile-moteur' },
  '7914': { name: 'Energy Combi LL 5W-30', type: 'huile-moteur' },
  '7908': { name: 'Elite 5W-40', type: 'huile-moteur' },
  '7705': { name: 'Classic 10W-40', type: 'huile-moteur' },
  '8945': { name: 'Racing 0W-40', type: 'huile-moteur' },
  '9991': { name: 'Antifreeze AG11', type: 'antigel' },
  '9994': { name: 'Antifreeze AG13', type: 'antigel' },
  '9992': { name: 'Antifreeze AG12+', type: 'antigel' },
  '4011': { name: 'Hypoid 80W-90', type: 'huile-transmission' },
  '4036': { name: 'ATF-A Suffix A', type: 'huile-transmission' },
  '8108': { name: 'FWD EXTRA 75W-140', type: 'huile-transmission' },
  '3087': { name: 'Brake DOT 4', type: 'liquide-frein' },
  '9021': { name: 'Antifreeze & Coolant AG11 koncentrat', type: 'antigel' },
  '9023': { name: 'Antifreeze & Coolant AG13', type: 'antigel' },
  '9025': { name: 'Antifreeze & Coolant AG13+', type: 'antigel' },
};

async function main() {
  const all = await prisma.product.findMany({
    where: { categoryId: 143, isActive: true },
    select: { id: true, title: true, code: true, crossCode: true },
  });

  const sd = all.filter(p => sc(p.title).match(/^SD[^A-Za-z]/));
  console.log(`\nTotal SD products: ${sd.length}\n`);
  console.log('══ LISTE COMPLÈTE DES 46 PRODUITS SD ══\n');

  const byType: Record<string, { catId: number; catSlug: string; products: { code: string; mannolRef: string; mannolName: string }[] }> = {
    'huile-moteur':       { catId: 41,  catSlug: 'lubrifiants-moteurs', products: [] },
    'antigel':            { catId: 43,  catSlug: 'liquide-de-refroidissement', products: [] },
    'huile-transmission': { catId: 44,  catSlug: 'liquides-de-transmission', products: [] },
    'liquide-frein':      { catId: 42,  catSlug: 'liquide-de-frein', products: [] },
    'additif':            { catId: 127, catSlug: 'oil-additives', products: [] },
    'inconnu':            { catId: 41,  catSlug: 'lubrifiants-moteurs (défaut)', products: [] },
  };

  for (const p of sd) {
    const code = sc(p.title);
    const cc = p.crossCode ?? '';
    
    // Extract MANNOL ref
    const mannolRefs: string[] = [];
    for (const line of cc.split(/[\r\n,]+/)) {
      const colonIdx = line.indexOf(':');
      if (colonIdx < 2) continue;
      const brand = line.slice(0, colonIdx).trim().toUpperCase();
      const ref = line.slice(colonIdx + 1).trim();
      if (brand === 'MANNOL' || brand === 'SCT - MANNOL' || brand === 'SCT') {
        mannolRefs.push(ref);
      }
    }
    
    // Try to decode
    let mannolRef = mannolRefs[0] ?? '(vide)';
    // Extract just the number part for catalog lookup
    const numMatch = mannolRef.match(/(\d{4,5})/);
    const num = numMatch ? numMatch[1] : '';
    const catalogEntry = MANNOL_CATALOG[num] ?? MANNOL_CATALOG[mannolRef] ?? null;
    
    const type = catalogEntry?.type ?? 'inconnu';
    const mannolName = catalogEntry?.name ?? `MANNOL:${mannolRef} (???)`;
    
    console.log(`  ${code.padEnd(12)} → MANNOL:${mannolRef.padEnd(8)} → ${type.padEnd(20)} ${mannolName}`);
    byType[type].products.push({ code, mannolRef, mannolName });
  }

  console.log('\n══ RÉPARTITION PAR TYPE ══\n');
  for (const [type, info] of Object.entries(byType)) {
    if (info.products.length === 0) continue;
    console.log(`  ${type.toUpperCase()} (${info.products.length} produits) → catId=${info.catId} (${info.catSlug})`);
    for (const p of info.products) {
      console.log(`    ${p.code} → ${p.mannolName}`);
    }
  }

  console.log('\n══ MAPPING SD AFFINÉ PAR SOUS-CATÉGORIE ══\n');
  for (const [type, info] of Object.entries(byType)) {
    if (info.products.length === 0) continue;
    console.log(`  ${String(info.products.length).padStart(3)} produits → catId=${info.catId} (${info.catSlug})`);
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
