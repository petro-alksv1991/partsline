/**
 * Correction 2 — application (écriture DB). Ajoute (non destructif) les réfs NETTOYÉES prouvées
 * par TecDoc au crossCode, pour que getRefs les extraie (les tokens malformés existants — réf
 * collée à la marque / dump clé:valeur — restent mais sont inoffensifs).
 *   #4915 refroidisseur-d-huile : OE OM642 « Joint, radiateur d'huile » (searchType=1 14-22, cohérent)
 *   #4729 filtres-huiles        : article MANN « HU 711/51 X » (searchType=0=1, cohérent ; lié 733/19977/11130)
 *   #426  : NON modifié (déjà affichable via son code OE 1608706680 ; OE crossCode hétérogènes → risque FP)
 * Idempotent. Usage : DATABASE_URL=<prod> npx tsx scripts/audit-fix-c2apply.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getRefs, normalize } from '../lib/oem-match';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: isLocal ? url : strip(url), ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) }) });

// réfs propres prouvées TecDoc à garantir présentes (séparées par virgule pour getRefs).
const FIX: Array<{ id: number; clean: string[] }> = [
  { id: 4915, clean: ['A6421880480', '6421880480', 'A6421880580', '6421880580', 'A6421880180', '6421880180'] },
  { id: 4729, clean: ['HU 711/51 X'] },
];

async function main() {
  console.log(`DB=${isLocal ? 'LOCALE ⚠' : 'PROD'} | C2 application\n`);
  for (const f of FIX) {
    const p = await prisma.product.findUnique({ where: { id: f.id }, select: { id: true, crossCode: true, title: true } });
    if (!p) { console.log(`#${f.id} introuvable`); continue; }
    const present = new Set(getRefs({ sku: null, code: null, crossCode: p.crossCode }).map(normalize));
    const toAdd = f.clean.filter(r => !present.has(normalize(r)));
    if (toAdd.length === 0) { console.log(`#${f.id} déjà OK (réfs présentes) — aucune écriture`); continue; }
    const newCross = (p.crossCode ? p.crossCode.replace(/\s*$/, '').replace(/,\s*$/, '') + ',\n' : '') + toAdd.join(', ');
    await prisma.product.update({ where: { id: f.id }, data: { crossCode: newCross } });
    // vérif relecture
    const after = await prisma.product.findUnique({ where: { id: f.id }, select: { crossCode: true } });
    const nowPresent = new Set(getRefs({ sku: null, code: null, crossCode: after!.crossCode }).map(normalize));
    const ok = f.clean.every(r => nowPresent.has(normalize(r)));
    console.log(`#${f.id} "${p.title.slice(0, 44)}" → +[${toAdd.join(', ')}] | getRefs contient les réfs nettoyées : ${ok ? '✓' : '✗'}`);
  }
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
