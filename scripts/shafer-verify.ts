import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });
function sc(t: string) { return t.replace(/ ?[-–] ?[Ss]ha[fä]er.*$/i, '').trim(); }

async function main() {
  const all = await prisma.product.findMany({
    where: { categoryId: 143, isActive: true },
    select: { id: true, title: true, crossCode: true },
  });
  
  // SCB examples with full crossCode
  console.log('══ SCB examples ══');
  const scb = all.filter(p => sc(p.title).startsWith('SCB')).slice(0, 5);
  for (const p of scb) {
    const cc = (p.crossCode ?? '').split(/[\r\n]+/).filter(Boolean);
    const known = cc.filter(l => {
      const brand = l.split(':')[0]?.trim().toUpperCase();
      return ['FAG','SKF','SNR','TRW','TEXTAR','BREMBO','MANN-FILTER','KNECHT','HENGST FILTER','VALEO','DELPHI','MAHLE','NRF','NISSENS','FEBI','VAICO'].includes(brand);
    });
    console.log(`  ${sc(p.title)}: ${known.slice(0, 5).join(' | ') || cc.slice(0, 3).join(' | ') || '(vide)'}`);
  }
  
  // SD examples
  console.log('\n══ SD examples ══');
  const sd = all.filter(p => sc(p.title).startsWith('SD')).slice(0, 5);
  for (const p of sd) {
    const cc = (p.crossCode ?? '').split(/[\r\n]+/).filter(Boolean);
    const known = cc.filter(l => {
      const brand = l.split(':')[0]?.trim().toUpperCase();
      return ['FAG','SKF','SNR','TRW','TEXTAR','BREMBO','MANN-FILTER','KNECHT','HENGST FILTER','VALEO','DELPHI','MAHLE','NRF','NISSENS','FEBI','VAICO','KYB','SACHS','BILSTEIN','MONROE'].includes(brand);
    });
    console.log(`  ${sc(p.title)}: ${known.slice(0, 5).join(' | ') || cc.slice(0, 3).join(' | ') || '(vide)'}`);
  }
  
  // SM examples - more detail
  console.log('\n══ SM examples (10) ══');
  const sm = all.filter(p => sc(p.title).startsWith('SM')).slice(0, 10);
  for (const p of sm) {
    const cc = (p.crossCode ?? '').split(/[\r\n]+/).filter(Boolean);
    const known = cc.filter(l => {
      const brand = l.split(':')[0]?.trim().toUpperCase();
      return ['FAG','SKF','SNR','TRW','FEBI','VAICO','LEMFOERDER','MEYLE','DELPHI'].includes(brand);
    });
    console.log(`  ${sc(p.title)}: ${known.slice(0, 4).join(' | ') || '(vide)'}`);
  }
  
  // LPG examples
  console.log('\n══ LPG examples ══');
  const lpg = all.filter(p => sc(p.title).startsWith('LPG')).slice(0, 5);
  for (const p of lpg) {
    const cc = (p.crossCode ?? '').split(/[\r\n]+/).filter(Boolean).slice(0, 4);
    console.log(`  ${sc(p.title)}: ${cc.join(' | ') || '(vide)'}`);
  }

  // Counts per prefix for the report
  console.log('\n══ MAPPING PROPOSÉ (DRY-RUN SUMMARY) ══');
  const mapping: Record<string, { catId: number; catSlug: string; confidence: string }> = {
    'SX':  { catId: 36,  catSlug: 'filtres-air',                         confidence: 'ÉLEVÉE (MANN:C, KNECHT:LX)' },
    'SH':  { catId: 71,  catSlug: 'roulement-de-roue-et-moyeu-de-roue',  confidence: 'ÉLEVÉE (FAG, SKF, SNR)' },
    'SA':  { catId: 37,  catSlug: 'filtre-d-habitacle',                   confidence: 'ÉLEVÉE (KNECHT:LA, MANN:CU)' },
    'SAK': { catId: 37,  catSlug: 'filtre-d-habitacle',                   confidence: 'ÉLEVÉE (KNECHT:LAK, MANN:CUK)' },
    'ECO': { catId: 37,  catSlug: 'filtre-d-habitacle',                   confidence: 'ÉLEVÉE (KNECHT:LAK, MANN:CU)' },
    'FOE': { catId: 39,  catSlug: 'filtres-huiles',                       confidence: 'ÉLEVÉE (MANN:HU, KNECHT:OX)' },
    'FOM': { catId: 39,  catSlug: 'filtres-huiles',                       confidence: 'ÉLEVÉE (MANN:W, KNECHT:OC)' },
    'FM':  { catId: 38,  catSlug: 'filtres-carburant',                    confidence: 'ÉLEVÉE (MANN:WK, KNECHT:KL)' },
    'FE':  { catId: 38,  catSlug: 'filtres-carburant',                    confidence: 'ÉLEVÉE (MANN:PU, KNECHT:KX)' },
    'FC':  { catId: 38,  catSlug: 'filtres-carburant',                    confidence: 'ÉLEVÉE (MANN:WK, KNECHT:KC)' },
    'SB':  { catId: 49,  catSlug: 'plaquettes-de-frein',                  confidence: 'ÉLEVÉE (TRW:GDB, TEXTAR)' },
    'SM':  { catId: 74,  catSlug: 'joints-rotule-et-composants-associs',  confidence: 'MOYENNE (TRW:JBJ, SKF:VKDS)' },
    'GP':  { catId: 58,  catSlug: 'composants-et-courroie-accessoire',    confidence: 'ÉLEVÉE (SKF:VKM, SNR:DPF)' },
    'AT':  { catId: 68,  catSlug: 'filtre-de-transmission-automatique',   confidence: 'ÉLEVÉE (KNECHT:HX, MANN:H/HU)' },
    'DSF': { catId: 71,  catSlug: 'roulement-de-roue-et-moyeu-de-roue',  confidence: 'ÉLEVÉE (FAG:773)' },
    'SD':  { catId: 116, catSlug: 'amortisseur',                          confidence: 'À VÉRIFIER' },
    'SCB': { catId: -1,  catSlug: '?',                                    confidence: 'FAIBLE — vérif manuelle' },
    'LPG': { catId: -1,  catSlug: '?',                                    confidence: 'FAIBLE — vérif manuelle' },
  };
  
  const prefixCounts = new Map<string, number>();
  for (const p of all) {
    const code = sc(p.title);
    const m = code.match(/^([A-Za-z]+)/);
    if (m) prefixCounts.set(m[1].toUpperCase(), (prefixCounts.get(m[1].toUpperCase()) ?? 0) + 1);
  }
  
  let totalMapped = 0, totalManual = 0;
  for (const [pre, info] of Object.entries(mapping)) {
    const count = prefixCounts.get(pre) ?? 0;
    if (info.catId === -1) totalManual += count;
    else totalMapped += count;
    const target = info.catId === -1 ? '??? MANUEL' : `→ catId=${info.catId} (${info.catSlug})`;
    console.log(`  ${pre.padEnd(6)} ×${String(count).padStart(4)}  ${target}  [${info.confidence}]`);
  }
  
  // Other prefixes
  const knownPrefixes = new Set(Object.keys(mapping));
  let otherCount = 0;
  const otherPrefixes: [string, number][] = [];
  for (const [pre, cnt] of prefixCounts) {
    if (!knownPrefixes.has(pre)) { otherCount += cnt; otherPrefixes.push([pre, cnt]); }
  }
  if (otherPrefixes.length > 0) {
    console.log(`  Autres  ×${otherCount}  → vérif manuelle: ${otherPrefixes.map(([p,c]) => `${p}(${c})`).join(', ')}`);
    totalManual += otherCount;
  }
  
  console.log(`\n  AUTO-MAPPABLE (confiance haute/moyenne) : ${totalMapped} produits`);
  console.log(`  NÉCESSITE VÉRIFICATION MANUELLE          : ${totalManual} produits`);
  console.log(`  TOTAL                                    : ${all.length} produits`);
}
main().catch(console.error).finally(() => prisma.$disconnect());
