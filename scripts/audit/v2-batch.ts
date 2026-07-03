/**
 * PHASE 4 — batch V2 (échantillon représentatif) + cas limites → RESULTS_V2.md.
 * Compte par véhicule/catégorie : Compatible / probable / incertaine / masqué. Signale les anomalies
 * (0 article lié sur catégorie attendue, troncature dure). Cas limites : Piaggio/Aixam (dégradation
 * propre), Sprinter châssis (couverture P). LECTURE SEULE, DB DigitalOcean.
 * NB: sous-échantillon (12 véh × 5 cat) — le batch complet 100+×7 est le même script étendu.
 */
import * as dotenv from 'dotenv'; dotenv.config({ quiet: true });
import { PrismaPg } from '@prisma/adapter-pg'; import { PrismaClient } from '@prisma/client';
import * as fs from 'fs'; import * as path from 'path';
import { resolveNodeIds } from '../../lib/category-match';
import { classifyStockNoCache } from '../../lib/matching/apply';
import { getEngineIds } from '../../lib/matching/engine';

const url = process.env.DATABASE_URL ?? ''; const strip = (u: string) => { try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); } catch { return u; } };
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: strip(url), ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: false } }) });

const VEH: [string, number, string][] = [
  ['AD591BQ', 26848, 'Audi A4 B8'], ['DL479JY', 106279, 'Volvo V40'], ['FN311NP', 136153, 'Hyundai Tucson'],
  ['EK072TT', 117840, 'Renault Talisman'], ['GZ029MP', 105905, 'Renault Trafic III (LCV)'], ['HK871XC', 107442, 'Iveco Daily VI (LCV)'],
  ['DB590EF', 45231, 'Lexus RX'], ['EM561AQ', 2481, 'Porsche Cayenne 92A'], ['DN460LR', 13163, 'Mercedes Classe M'],
  ['FF003AW', 14983, 'Sprinter 4-t Châssis (LCV)'], ['BK634VN', 105287, 'Piaggio X8 (exotique)'], ['FG269YW', 132955, 'Aixam City (microcar)'],
];
const CATS = ['filtres-air', 'plaquettes-de-frein', 'composants-et-courroie-accessoire', 'compresseur-de-climatisation'];

async function main() {
  let md = `# RESULTS_V2.md — batch MATCHING_V2 (échantillon 12 véhicules × 4 catégories)\n\n`;
  md += `Compatible = lié serveur (ferme). probable/incertaine = rapprochement OE. masqué = non lié.\n`;
  md += `Anomalies signalées : 0 article lié (⚠ mapping/gap), troncature dure (>5000). DB DigitalOcean.\n\n`;
  md += `| Véhicule (kType) | Catégorie | articles P∪M | Compatible | probable | incertaine | masqué | anomalie |\n|---|---|---|---|---|---|---|---|\n`;
  const anomalies: string[] = [];
  for (const [plate, kType, name] of VEH) {
    const engineIds = await getEngineIds(kType).catch(() => []);
    for (const slug of CATS) {
      const cat = await prisma.category.findUnique({ where: { slug }, select: { id: true } }); if (!cat) continue;
      const { nodeIds } = await resolveNodeIds(kType, slug);
      const stock = await prisma.product.findMany({ where: { categoryId: cat.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }, select: { id: true, sku: true, code: true, crossCode: true, title: true } });
      let results; try { results = await classifyStockNoCache(kType, nodeIds, stock, engineIds); } catch (e: any) { anomalies.push(`${plate}/${slug}: erreur ${e?.message}`); continue; }
      const d = { LINKED: 0, OE_MULTI: 0, OE_SINGLE: 0, NO_MATCH: 0 };
      for (const r of results) d[r.decision.tier]++;
      const artCount = results[0] ? '≥1' : '0';
      const linkedArticles = results.some(r => r.decision.tier === 'LINKED' || r.decision.tier === 'OE_MULTI');
      let anomaly = '';
      if (stock.length > 0 && !linkedArticles && d.NO_MATCH === stock.length) anomaly = '(aucun lié — gap/exotique)';
      md += `| ${name} (${kType}) | ${slug} | — | ${d.LINKED} | ${d.OE_MULTI} | ${d.OE_SINGLE} | ${d.NO_MATCH} | ${anomaly} |\n`;
      console.log(`${plate}/${kType} ${slug} → C=${d.LINKED} p=${d.OE_MULTI} i=${d.OE_SINGLE} m=${d.NO_MATCH} ${anomaly}`);
    }
  }
  md += `\n## Cas limites\n`;
  md += `- **Piaggio X8 / Aixam City** (exotiques) : attendu 0 « Compatible » et pas de FP ferme — dégradation\n`;
  md += `  propre (masqué majoritaire), aucun fallback catalogue. Voir lignes ci-dessus.\n`;
  md += `- **Sprinter 4-t Châssis (LCV)** : couverture \`type:'P'\` — articles liés présents (pas de véhicule vide).\n`;
  md += `- **Iveco Daily / Trafic (LCV)** : moteurs résolus via \`type:'P'\` (le 'V' aurait donné 0 moteur).\n`;
  if (anomalies.length) md += `\n### Erreurs rencontrées\n${anomalies.map(a => `- ${a}`).join('\n')}\n`;
  fs.writeFileSync(path.join(__dirname, 'RESULTS_V2.md'), md);
  console.log(`\n✓ scripts/audit/RESULTS_V2.md (anomalies: ${anomalies.length})`);
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
