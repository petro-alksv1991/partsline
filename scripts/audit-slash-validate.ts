/**
 * ÉTАПА 2 (валідація) — для КОЖНОГО кандидата "two-refs" (обидві сторони "/" схожі на
 * повний номер) перевіряємо ЕМПІРИЧНО через TecDoc (searchType=0 exact, глобально),
 * яка інтерпретація коректна:
 *   concat>0                 → "/" — внутрішня пунктуація ОДНОГО реального номера (поточна
 *                              поведінка getRefs ПРАВИЛЬНА, splittati зламало б).
 *   concat=0 & left&right>0  → ДВА окремі реальні номери → конкатенація ГУБИТЬ обидва
 *                              (хибний негатив) → фікс виправданий.
 *   concat=0 & лише одна>0   → "/" відділяє реальний реф від суфікса-сміття → спліт відновлює 1.
 *   усе 0                    → внутрішні/невідомі рефи → на матчинг не впливає.
 * Жорсткіший фільтр: обидві сторони ≥4 цифри, права без суфіксів-сміття (PROMO/KIT/PCS/ECO/…).
 * Réponses API brutes conservées (docs/.tecdoc-raw-responses.json). LECTURE SEULE.
 */
import { prisma, tecdocRaw, bodyArticleExact, flushCaptures, norm } from './_audit-lib';
import { getRefs } from '../lib/oem-match';
import * as fs from 'fs';

const JUNK = /(PROMO|KIT|PCS|MSP|MSM|\bMS\b|LF|ECO|SET|STK|BOX|PAIR|PROMOTION)/i;
const digits = (s: string) => (s.match(/\d/g) ?? []).length;
const isRefSide = (s: string) => { const n = norm(s); return n.length >= 5 && digits(s) >= 4 && !JUNK.test(s); };

async function exists(ref: string, label: string): Promise<{ total: number; mfr: string | null }> {
  const n = norm(ref);
  if (n.length < 3) return { total: -2, mfr: null };
  const r = await tecdocRaw(label, bodyArticleExact(n));
  if (!r) return { total: -1, mfr: null };
  return { total: r.totalMatchingArticles ?? r.articles?.length ?? 0, mfr: r.articles?.[0]?.mfrName ?? null };
}

async function main() {
  const products = await prisma.product.findMany({
    where: { isActive: true, crossCode: { not: null } },
    select: { id: true, sku: true, crossCode: true },
  });

  // Збираємо УНІКАЛЬНІ пари (concat,left,right) жорсткого фільтра.
  type Cand = { token: string; left: string; right: string; productIds: number[] };
  const byKey = new Map<string, Cand>();
  for (const p of products) {
    for (const tok of getRefs({ sku: null, code: null, crossCode: p.crossCode })) {
      if (!tok.includes('/')) continue;
      const segs = tok.split('/');
      for (let i = 0; i < segs.length - 1; i++) {
        const l = segs[i], r = segs[i + 1];
        if (!isRefSide(l) || !isRefSide(r)) continue;
        const key = `${norm(l)}/${norm(r)}`;
        const c = byKey.get(key) ?? { token: tok.slice(0, 40), left: l.trim(), right: r.trim(), productIds: [] };
        if (!c.productIds.includes(p.id)) c.productIds.push(p.id);
        byKey.set(key, c);
      }
    }
  }
  const cands = [...byKey.values()];
  const productsGenuine = new Set(cands.flatMap(c => c.productIds));
  console.log(`Кандидатів two-refs (жорсткий фільтр): ${cands.length} унікальних пар, ${productsGenuine.size} продуктів (${((productsGenuine.size / products.length) * 100).toFixed(2)}%)\n`);

  const results: any[] = [];
  let lost = 0, concatOk = 0, partial = 0, neither = 0;
  for (const c of cands) {
    const concat = await exists(c.left + c.right, `e2slash:concat:${norm(c.left)}${norm(c.right)}`);
    const left = await exists(c.left, `e2slash:left:${norm(c.left)}`);
    const right = await exists(c.right, `e2slash:right:${norm(c.right)}`);
    let verdict: string;
    if (concat.total > 0) { verdict = 'CONCAT réel (getRefs OK)'; concatOk++; }
    else if (left.total > 0 && right.total > 0) { verdict = 'DEUX RÉFS (concat perd les 2 → fix justifié)'; lost++; }
    else if (left.total > 0 || right.total > 0) { verdict = 'PARTIEL (1 réf réelle + suffixe)'; partial++; }
    else { verdict = 'NI (aucune réelle → sans impact)'; neither++; }
    results.push({ pair: `${c.left}/${c.right}`, nProducts: c.productIds.length, concat: concat.total, left: left.total, right: right.total, verdict });
    console.log(`${(c.left + '/' + c.right).padEnd(28)} concat=${concat.total} L=${left.total} R=${right.total} → ${verdict}`);
  }

  console.log('\n═══ BILAN ÉTAPE 2 (validation linkage) ═══');
  console.log(JSON.stringify({
    candidatsUniques: cands.length,
    produitsConcernes: productsGenuine.size,
    pctProduits: ((productsGenuine.size / products.length) * 100).toFixed(2) + '%',
    concatReel: concatOk, deuxRefsPerdues: lost, partiel: partial, aucuneReelle: neither,
  }, null, 2));
  console.log(`\n→ Décision : fix getRefs justifié ? ${lost > 0 ? `OUI si volume significatif (${lost} paires perdent 2 réfs réelles)` : 'NON — aucune paire ne perd 2 réfs réelles'}`);

  fs.writeFileSync('docs/.slash-validate.json', JSON.stringify({ results }, null, 2));
  flushCaptures('etape2_slash_validate');
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
