// Нечіткий пошук по title через pg_trgm word_similarity — ТІЛЬКИ як доповнення,
// коли точний пошук (ILIKE contains) дав мало результатів. Ніколи не замінює точний.
//
// Інфраструктура: розширення pg_trgm активне в prod (1.6). Індекс trigram на title
// відсутній → seq scan ~60 мс на 4800 рядків (прийнятно для рідкісного fallback).
//
// word_similarity(query, text) — порівнює запит із НАЙКРАЩИМ словом у тексті
// (не з усім рядком), тому "bosh" знаходить слово "bosch" у довгому заголовку.

import { Prisma } from '@prisma/client';
import { prisma } from './prisma';

// Поріг схожості: 0.5 — емпірично підібраний на prod.
//   bosh→BOSCH=0.600, filtr→filtre=0.833, plaquete→plaquette=0.778 (проходять)
//   bosh→шум (Boulon, boot) макс 0.400 (відсікається)
export const FUZZY_SIM_THRESHOLD = 0.5;

// Fallback вмикається лише якщо точний пошук дав < N результатів.
export const FUZZY_RESULT_THRESHOLD = 3;

// Мінімальна довжина токена для нечіткого пошуку — коротші (2–3 літери) дають шум.
export const FUZZY_MIN_TOKEN_LEN = 4;

// Максимум результатів fuzzy-fallback.
const FUZZY_LIMIT = 50;

// Десакцентує рядок (é→e, à→a, ç→c…). Застосовується СИМЕТРИЧНО до токена (тут)
// і до title в SQL (translate нижче) — інакше "demareur" не знайшов би "démarreur".
// Принцип той самий, що в normalize() для OEM: прибрати варіативність перед зіставленням.
export function deaccent(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// SQL-еквівалент deaccent() для title (lower вже застосовано перед translate).
// FROM/TO покривають французькі акценти; довжини рядків мають збігатися.
const ACCENT_FROM = 'àâäáãéèêëíìîïóòôöõúùûüçñÿ';
const ACCENT_TO   = 'aaaaaeeeeiiiiooooouuuucny';
const titleDeaccent = Prisma.sql`translate(lower(title), ${ACCENT_FROM}, ${ACCENT_TO})`;

// Чи запит придатний для нечіткого fallback. Витягує токени-кандидати (≥ MIN_TOKEN_LEN).
// Повертає [] якщо запит схожий на OEM-реф (цифрові коди не можна нечітко зіставляти).
export function fuzzyTokens(q: string): string[] {
  const stripped = q.replace(/[\s\-.]/g, '');
  // OEM-подібний (містить цифру і довгий) — не для нечіткого пошуку по title
  if (stripped.length >= 5 && /\d/.test(stripped)) return [];
  return deaccent(q)
    .toLowerCase()
    .split(/\s+/)
    .filter(t => t.length >= FUZZY_MIN_TOKEN_LEN && !/\d/.test(t));
}

// Нечіткий пошук по title: повертає id продуктів, де КОЖЕН токен має
// word_similarity ≥ поріг проти заголовка (AND-семантика). Сортує за сумою схожостей.
export async function fuzzyTitleSearch(tokens: string[]): Promise<number[]> {
  if (tokens.length === 0) return [];

  // title десакцентований (симетрично до токена, вже десакцентованого fuzzyTokens)
  const conds   = tokens.map(t => Prisma.sql`word_similarity(${t}, ${titleDeaccent}) >= ${FUZZY_SIM_THRESHOLD}`);
  const simSum  = tokens.map(t => Prisma.sql`word_similarity(${t}, ${titleDeaccent})`);

  const rows = await prisma.$queryRaw<{ id: number }[]>`
    SELECT id
    FROM "Product"
    WHERE "isActive" AND ${Prisma.join(conds, ' AND ')}
    ORDER BY (${Prisma.join(simSum, ' + ')}) DESC
    LIMIT ${FUZZY_LIMIT}
  `;
  return rows.map(r => r.id);
}
