// Préchauffage du cache persistant V4 (TecdocLinkedSetCache) pour les véhicules les plus recherchés.
// Peuple la DB → tout instance prod lit le cache dès le 1er hit → PAS de cold 12-15s (ni ~7s de build)
// sur les véhicules populaires. Aucun impact matching (ne fait que pré-remplir le cache lu par le runtime).
// À lancer après chaque déploiement / refresh TecDoc (cron), ou ponctuellement.
//   DATABASE_URL=<prod DO> npx tsx scripts/v4_warm_cache.ts [N=200]
import { readFileSync } from 'node:fs';
// .env pour les clés TecDoc ; DATABASE_URL vient de l'environnement (prod), PAS écrasé.
for (const ln of readFileSync('.env', 'utf8').split('\n')) {
  const m = ln.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)$/);
  if (m && m[1] !== 'DATABASE_URL' && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
import { prisma } from '../lib/prisma';
import { getLinkedLegacyIds } from '../lib/matching/v4';
import { getEngineIds } from '../lib/matching/engine';

const N = parseInt(process.argv[2] ?? '200', 10);
const POOL = 3; // doux pour TecAlliance (chaque build utilise déjà un pool interne)

(async () => {
  const host = (() => { try { return new URL(process.env.DATABASE_URL ?? '').hostname; } catch { return '?'; } })();
  console.log(`[garde-fou] DB host=${host} · préchauffage top ${N} véhicules`);
  const rows = await prisma.$queryRawUnsafe<Array<{ kt: number; l: bigint }>>(
    `SELECT "kTypeNumber" AS kt, sum(lookups) AS l FROM "VehicleLookupCache" GROUP BY "kTypeNumber" ORDER BY l DESC LIMIT ${N}`,
  );
  console.log(`${rows.length} kTypes à préchauffer`);
  let done = 0, ms = 0;
  for (let i = 0; i < rows.length; i += POOL) {
    await Promise.all(rows.slice(i, i + POOL).map(async r => {
      const kt = Number(r.kt); const t0 = Date.now();
      const eids = await getEngineIds(kt).catch(() => [] as number[]);
      await getLinkedLegacyIds(kt, [1], eids).catch(() => {}); // effet de bord : build full + persist DB
      const dt = Date.now() - t0; ms += dt;
      console.log(`  ✓ kt${kt} (${(dt / 1000).toFixed(1)}s)`);
    }));
    done += Math.min(POOL, rows.length - i);
  }
  console.log(`\n✅ ${done} véhicules préchauffés · ${(ms / 1000 / Math.max(1, done)).toFixed(1)}s/véh moyen · cache DB peuplé`);
  await prisma.$disconnect();
})().catch(e => { console.error('ERR', e); process.exit(1); });
