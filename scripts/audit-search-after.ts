/**
 * Tests post-fix — même 10 cas qu'avant + autocomplete title
 * Simule la logique EXACTE de app/search/page.tsx après corrections.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma  = new PrismaClient({ adapter });

// ── Copie exacte des fonctions fixes ─────────────────────────────────────────

function isOemQuery(q: string): boolean {
  if (!/\s/.test(q)) return false;
  const stripped = q.replace(/[\s\-\.]/g, '');
  return stripped.length >= 5 && /\d/.test(stripped);
}
function normalizeOemQuery(q: string): string {
  return q.replace(/[\s\-\.]/g, '').toUpperCase();
}

type P = { id: number; title: string; sku: string | null; code: string | null; crossCode: string | null; description: string | null };

function scoreProduct(p: P, q: string): number {
  const qLow   = q.toLowerCase();
  const tokens = qLow.split(/\s+/).filter(t => t.length > 1);
  const t      = (p.title ?? '').toLowerCase();
  const c      = (p.code  ?? '').toLowerCase();
  const s      = (p.sku   ?? '').toLowerCase();

  let score = (t === qLow || c === qLow || s === qLow) ? 6
            : (t.startsWith(qLow) || c.startsWith(qLow) || s.startsWith(qLow)) ? 4
            : 1;

  const titleWords = (p.title ?? '').split(/\s+/);
  if (tokens.some(tok => titleWords.some(w => w === tok.toUpperCase()))) score += 2;

  if (score < 3 && p.crossCode) {
    const isBrand = tokens.some(tok =>
      p.crossCode!.split(/[,\r\n]+/).some(part => part.split(':')[0].trim().toLowerCase() === tok)
    );
    if (isBrand) score = 2;
  }
  return score;
}

async function searchPage(q: string) {
  if (q.length < 3) return { results: [], totalCount: 0, note: 'Query < 3 chars — bloqué' };

  const oemLike   = isOemQuery(q);
  const searchQ   = oemLike ? normalizeOemQuery(q) : q;
  const tokens    = q.trim().split(/\s+/).filter(t => t.length > 1);
  const multiWord = !oemLike && tokens.length > 1;

  const rows = multiWord
    ? await prisma.product.findMany({
        where: {
          isActive: true,
          AND: tokens.map(token => ({
            OR: [
              { title:       { contains: token, mode: 'insensitive' as const } },
              { code:        { contains: token, mode: 'insensitive' as const } },
              { crossCode:   { contains: token, mode: 'insensitive' as const } },
              { description: { contains: token, mode: 'insensitive' as const } },
            ],
          })),
        },
        select: { id: true, title: true, sku: true, code: true, crossCode: true, description: true },
      })
    : await prisma.product.findMany({
        where: {
          isActive: true,
          OR: [
            { title:       { contains: searchQ, mode: 'insensitive' as const } },
            { code:        { contains: searchQ, mode: 'insensitive' as const } },
            { sku:         { contains: searchQ, mode: 'insensitive' as const } },
            { crossCode:   { contains: searchQ, mode: 'insensitive' as const } },
            { description: { contains: searchQ, mode: 'insensitive' as const } },
          ],
        },
        select: { id: true, title: true, sku: true, code: true, crossCode: true, description: true },
      });

  const scoreQ = oemLike ? searchQ : q;
  rows.sort((a, b) => {
    const diff = scoreProduct(b, scoreQ) - scoreProduct(a, scoreQ);
    return diff !== 0 ? diff : (a.title ?? '').localeCompare(b.title ?? '');
  });

  return { results: rows, totalCount: rows.length, oemLike, searchQ, multiWord };
}

function normalizePartCode(raw: string) {
  const s = (raw || '').toUpperCase().trim();
  const afterColon = s.includes(':') ? s.split(':').pop()! : s;
  return afterColon.replace(/\s/g, '').replace(/[^A-Z0-9]/g, '');
}

async function autocomplete(plate: string) {
  const codeRaw  = plate.includes(':') ? plate.split(':').pop()!.trim().replace(/\s/g, '') : plate.replace(/\s/g, '');
  const codeNorm = normalizePartCode(plate);
  if (codeNorm.length < 3) return [];
  return prisma.product.findMany({
    where: {
      OR: [
        { sku:       { contains: codeRaw,      mode: 'insensitive' } },
        { code:      { contains: codeRaw,      mode: 'insensitive' } },
        { crossCode: { contains: codeRaw,      mode: 'insensitive' } },
        { crossCode: { contains: codeNorm,     mode: 'insensitive' } },
        { title:     { contains: plate.trim(), mode: 'insensitive' } },  // FIX 3
      ],
    },
    take: 8,
    select: { id: true, title: true, sku: true, code: true },
  });
}

// ─────────────────────────────────────────────────────────────────────────────

const CASES: Array<{ label: string; q: string; mode: 'search' | 'autocomplete'; before: string }> = [
  { label: '1. OEM avec espaces',          q: '651 090 31 52',    mode: 'search',       before: '20+ résultats bruités, 1248ms' },
  { label: '2. OEM sans espaces',          q: '6510903152',       mode: 'search',       before: '5 résultats, 417ms ✅' },
  { label: '3. OEM avec préfixe A',        q: 'A 651 090 31 52',  mode: 'search',       before: '20+ résultats bruités, 820ms' },
  { label: '4. SKU exact',                 q: '291920070300',     mode: 'search',       before: '4 résultats, 439ms ✅' },
  { label: '5. Référence partielle',       q: '29192',            mode: 'search',       before: '20+ résultats, 904ms ⚠️' },
  { label: '6. Marque seule',              q: 'FEBI',             mode: 'search',       before: '3735 résultats, 168ms ❌ vol.' },
  { label: '7. Nom de pièce français',     q: 'plaquette frein avant', mode: 'search', before: '20+ résultats, 778ms ✅' },
  { label: '8. Faute de frappe',           q: 'plaquete',         mode: 'search',       before: '0 résultats ❌' },
  { label: '9. Ref avec points/tirets',    q: '13.0460-4877.2',   mode: 'search',       before: '5 résultats, 622ms ✅' },
  { label: '10. Requête courte (2c)',      q: 'fe',               mode: 'search',       before: '4565 résultats ❌' },
  { label: '11. Autocomplete nom pièce',  q: 'plaquette',        mode: 'autocomplete', before: '0 résultats ❌ (title absent)' },
  { label: '12. Autocomplete OEM spaces', q: '651 090 31 52',    mode: 'autocomplete', before: '5 résultats ✅ (déjà OK)' },
];

async function main() {
  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log(' Tests post-fix — comparaison avant/après');
  console.log('══════════════════════════════════════════════════════════════════════\n');

  for (const tc of CASES) {
    const t0 = Date.now();
    let count = 0;
    let top3: { id: number; title: string; score?: number }[] = [];
    let note = '';

    if (tc.mode === 'search') {
      const res = await searchPage(tc.q);
      const ms  = Date.now() - t0;
      count = res.totalCount;
      note  = 'note' in res && res.note ? res.note : `oemLike=${res.oemLike}, searchQ="${res.searchQ}", multiWord=${res.multiWord}`;
      top3  = 'results' in res ? res.results.slice(0, 3).map(p => ({
        id:    p.id,
        title: p.title,
        score: scoreProduct(p, ('oemLike' in res && res.oemLike) ? res.searchQ! : tc.q),
      })) : [];

      const verdict = count === 0 ? '❌ AUCUN'
                    : count >= 3000 ? '⚠️  VOLUME'
                    : count <= 20 && count > 0 ? '✅ PRÉCIS'
                    : '⚠️  BRUIT';

      console.log(`[${verdict}] ${tc.label}`);
      console.log(`  AVANT : ${tc.before}`);
      console.log(`  APRÈS : ${count} résultats, ${ms}ms — ${note}`);
      for (const r of top3) console.log(`    [id=${r.id}, score=${r.score}] "${r.title.slice(0, 65)}"`);
    } else {
      const items = await autocomplete(tc.q);
      const ms    = Date.now() - t0;
      count = items.length;
      const verdict = count === 0 ? '❌ AUCUN' : '✅';
      console.log(`[${verdict}] ${tc.label}`);
      console.log(`  AVANT : ${tc.before}`);
      console.log(`  APRÈS : ${count} suggestions, ${ms}ms`);
      for (const r of items.slice(0, 3)) console.log(`    [id=${r.id}] "${r.title.slice(0, 65)}"`);
    }
    console.log();
  }

  // Vérification scoring "FEBI" — confirme l'ordre score 3 > 2 > 1
  console.log('══ Scoring "FEBI" — top 5 avec scores ══\n');
  const febiRes = await searchPage('FEBI');
  const top5 = 'results' in febiRes ? febiRes.results.slice(0, 5).map(p => ({
    id:    p.id,
    title: p.title,
    score: scoreProduct(p, 'FEBI'),
  })) : [];
  for (const r of top5) console.log(`  [score=${r.score}] "${r.title.slice(0, 65)}"`);

  const scoreDistrib = 'results' in febiRes ? (() => {
    const dist: Record<number, number> = {};
    for (const p of febiRes.results) {
      const s = scoreProduct(p, 'FEBI');
      dist[s] = (dist[s] ?? 0) + 1;
    }
    return dist;
  })() : {};
  console.log('\n  Distribution scores "FEBI" :');
  for (const [s, n] of Object.entries(scoreDistrib).sort((a, b) => Number(b[0]) - Number(a[0]))) {
    const label = Number(s) >= 3 ? '← produit DE la marque'
                : Number(s) === 2 ? '← compatible FEBI (crossCode prefix)'
                : '← bruit (febi dans description/crossCode value)';
    console.log(`  score=${s} : ${n} produits  ${label}`);
  }
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
