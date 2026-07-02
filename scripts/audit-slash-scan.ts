/**
 * ÉTAПА 2 — скан патерну "/" у crossCode (5018 активних продуктів).
 * Питання: чи "/" всередині одного crossCode-токена розділяє ДВА окремі OE-номери
 * (тоді конкатенація губить матч = хибний негатив), чи це внутрішня пунктуація
 * одного номера ("WK 820/16" → "WK82016", яку TecDoc віддає без роздільника)?
 *
 * getRefs ділить crossCode лише на [,;\r\n]. Всередині токена "/" НЕ розділяє.
 * Класифікуємо кожен "/" у токені:
 *   - DATE/розмір (напр. "12/2019", "205/55") → ігноруємо (вже коректно оброблено)
 *   - CONCAT-suffix (одна сторона коротка, напр. "…/HD", "…/R", "820/16") → один номер
 *   - TWO-REFS (обидві сторони схожі на повний OE-реф: ≥5 символів + містять цифри) → підозра
 * LECTURE SEULE. Квантифікуємо частку TWO-REFS серед 5018.
 */
import { prisma } from './_audit-lib';
import { getRefs } from '../lib/oem-match';
import * as fs from 'fs';

type Bucket = 'date' | 'size' | 'concat-suffix' | 'two-refs';
const looksLikeRef = (s: string) => s.replace(/[^A-Za-z0-9]/g, '').length >= 5 && /\d/.test(s);

function classifySlash(left: string, right: string): Bucket {
  const l = left.trim(), r = right.trim();
  // Дата: MM/YYYY, MM/YY, YYYY/MM
  if (/^\d{1,2}$/.test(l) && /^\d{2,4}$/.test(r)) return 'date';
  if (/^(19|20)\d{2}$/.test(l) && /^\d{1,2}$/.test(r)) return 'date';
  // Розмір шини/перерізу: 205/55, 225/45 …
  if (/^\d{2,3}$/.test(l) && /^\d{2}$/.test(r)) return 'size';
  // Обидві сторони — повноцінні рефи → підозра на два окремі номери
  if (looksLikeRef(l) && looksLikeRef(r)) return 'two-refs';
  // Інакше — суфікс/варіант одного номера ("…/HD", "820/16", "…/R")
  return 'concat-suffix';
}

async function main() {
  const products = await prisma.product.findMany({
    where: { isActive: true, crossCode: { not: null } },
    select: { id: true, sku: true, crossCode: true },
  });
  console.log(`Продуктів активних з crossCode: ${products.length}\n`);

  const counts: Record<Bucket, number> = { date: 0, size: 0, 'concat-suffix': 0, 'two-refs': 0 };
  const twoRefsProducts: Array<{ id: number; sku: string | null; token: string; left: string; right: string }> = [];
  let productsWithSlashToken = 0;
  let productsWithTwoRefs = 0;

  for (const p of products) {
    // Ті самі токени, що бачить пайплайн матчингу (спліт на [,;\r\n], без "/").
    const tokens = getRefs({ sku: null, code: null, crossCode: p.crossCode });
    let hasSlashTok = false, hasTwoRefs = false;
    for (const tok of tokens) {
      if (!tok.includes('/')) continue;
      hasSlashTok = true;
      // Розбиваємо на всі сегменти по "/" і дивимось послідовні пари.
      const segs = tok.split('/');
      for (let i = 0; i < segs.length - 1; i++) {
        const b = classifySlash(segs[i], segs[i + 1]);
        counts[b]++;
        if (b === 'two-refs') {
          hasTwoRefs = true;
          if (twoRefsProducts.length < 60) twoRefsProducts.push({ id: p.id, sku: p.sku, token: tok.slice(0, 50), left: segs[i].trim().slice(0, 24), right: segs[i + 1].trim().slice(0, 24) });
        }
      }
    }
    if (hasSlashTok) productsWithSlashToken++;
    if (hasTwoRefs) { productsWithTwoRefs++; }
  }

  const pct = (n: number) => ((n / products.length) * 100).toFixed(2) + '%';
  console.log('═══ Розподіл "/" (по входженнях у токенах) ═══');
  console.log(JSON.stringify(counts, null, 2));
  console.log(`\nПродуктів з ≥1 токеном, що містить "/": ${productsWithSlashToken} (${pct(productsWithSlashToken)})`);
  console.log(`Продуктів з ≥1 "TWO-REFS" (підозра на 2 окремі номери): ${productsWithTwoRefs} (${pct(productsWithTwoRefs)})`);
  console.log(`\n→ Поріг рішення: TWO-REFS > 1% продуктів ? ${productsWithTwoRefs / products.length > 0.01 ? 'ТАК — корегувати getRefs' : 'НІ — не чіпати getRefs'}`);
  console.log('\nПриклади TWO-REFS (перевіримо linkage, щоб знати, чи це реально 2 номери):');
  for (const t of twoRefsProducts.slice(0, 30)) console.log(`  #${t.id} ${t.sku} token="${t.token}" | left="${t.left}" right="${t.right}"`);

  fs.writeFileSync('docs/.slash-scan.json', JSON.stringify({ total: products.length, counts, productsWithSlashToken, productsWithTwoRefs, samples: twoRefsProducts }, null, 2));
  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
