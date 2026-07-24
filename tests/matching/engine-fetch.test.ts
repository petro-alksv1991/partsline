import { describe, it, expect } from 'vitest';
import { fetchLinkedArticleSet, type Poster } from '../../lib/matching/engine';

// Poster factice : simule la pagination TecDoc (perPage=1000). Zéro réseau.
// `sizes[type]` = nombre total d'articles renvoyés pour ce linkageTargetType.
function fakePoster(sizes: { P: number; M?: number }): Poster {
  return async (body: Record<string, unknown>) => {
    const q = body.getArticles as { linkageTargetType: 'P' | 'M'; perPage: number; page: number };
    const total = q.linkageTargetType === 'P' ? sizes.P : (sizes.M ?? 0);
    const per: number = q.perPage;
    const page: number = q.page;
    const start = (page - 1) * per;
    const n = Math.max(0, Math.min(per, total - start));
    const prefix = q.linkageTargetType === 'P' ? 'PART' : 'MART';
    return {
      maxAllowedPage: Math.max(1, Math.ceil(total / per)),
      articles: Array.from({ length: n }, (_, i) => ({
        articleNumber: `${prefix}${start + i}`,
        mfrId: 10, mfrName: 'MANN',
        oemNumbers: [{ articleNumber: `OE${prefix}${start + i}`, mfrId: 5, mfrName: 'VW' }],
        genericArticles: [{ genericArticleId: 7, legacyArticleId: 1000 + start + i }],
      })),
    };
  };
}

describe('fetchLinkedArticleSet — pagination réelle et HARD_ARTICLE_CAP (5000)', () => {
  it('sous le cap : tout est ingéré, truncatedHard=false, P∪M avec mExtra', async () => {
    const set = await fetchLinkedArticleSet(1, [100030], { engineIds: [9], post: fakePoster({ P: 1500, M: 30 }) });
    expect(set.meta.truncatedHard).toBe(false);
    expect(set.meta.pArticles).toBe(1500);
    expect(set.meta.mArticles).toBe(30);
    expect(set.meta.mExtra).toBe(30);            // MART* jamais dans P → tous « extra moteur »
    expect(set.artNoIndex.size).toBe(1530);
    expect(set.artNoIndex.has('PART0')).toBe(true);
    expect(set.artNoIndex.has('MART29')).toBe(true);
    expect(set.oeIndex.has('OEPART0')).toBe(true);
    expect(set.oeToConstructors.get('OEPART0')?.has(5)).toBe(true);
  });

  it('au-delà du cap : la pagination S\'ARRÊTE et truncatedHard=true (source de FN v3_fallback)', async () => {
    const set = await fetchLinkedArticleSet(1, [100030], { engineIds: [], post: fakePoster({ P: 12_000 }) });
    expect(set.meta.truncatedHard).toBe(true);
    expect(set.meta.pArticles).toBe(5000);       // coupé au HARD_ARTICLE_CAP — tout article après = invisible
    expect(set.artNoIndex.has('PART4999')).toBe(true);
    expect(set.artNoIndex.has('PART5000')).toBe(false);
  });

  it('le cap déclenché côté P contamine le flag même si M est propre', async () => {
    const set = await fetchLinkedArticleSet(1, [], { engineIds: [9], post: fakePoster({ P: 6000, M: 10 }) });
    expect(set.meta.truncatedHard).toBe(true);
  });
});
