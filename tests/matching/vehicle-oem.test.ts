import { describe, expect, it } from 'vitest';
import {
  OEM_CACHE_TTL_MS,
  OemBuildCancelled,
  cacheVerdict,
  collectExactMakeOems,
  crossCodeMatches,
  isOemBuildCancelled,
  isOemCacheFresh,
  OEM_ARTICLE_CAP,
  oemBuildAction,
  remainingArticlePages,
  takeWithinCap,
  type OemCarrier,
} from '../../lib/matching/vehicle-oem';

const audi = (articleNumber: string, brandName: string) => ({
  oemNumbers: [{ articleNumber, brandName }],
});

describe('collectExactMakeOems', () => {
  it('garde un code Audi normalisé et rejette VW, VAG et un nombre ≤ 6 chiffres', () => {
    const set = collectExactMakeOems([
      audi('12345-A', 'Audi'),
      audi('647945', 'AUDI'),
      audi('WHT123456', 'VW'),
      audi('1K0615301AA', 'VAG'),
    ], 'AUDI');
    expect([...set]).toEqual(['12345A']);
  });

  it('ignore le type et le numéro d’article porteur', () => {
    const set = collectExactMakeOems([
      {
        articleNumber: 'MANN-HU7008Z',
        genericArticleId: 82,
        oemNumbers: [{ articleNumber: '06L115562', brandName: 'AUDI' }],
      } as OemCarrier,
    ], 'audi');
    expect(set.has('06L115562')).toBe(true);
  });

  it('marque vide → ensemble vide', () => {
    expect(collectExactMakeOems([audi('12345A', 'AUDI')], '  ').size).toBe(0);
  });
});

describe('crossCodeMatches', () => {
  const oems = new Set(['12345A']);

  it('matche un token de crossCode, pas le sku ni le code', () => {
    expect(crossCodeMatches('AUDI: 12345-A', oems)).toBe(true);
    expect(crossCodeMatches(null, oems)).toBe(false);
    expect(crossCodeMatches('647945', oems)).toBe(false);
  });
});

describe('remainingArticlePages', () => {
  it('не чіпає другу сторінку, коли перша вже закриває набір', () => {
    expect(remainingArticlePages(800, 800)).toEqual([]);
    expect(remainingArticlePages(1000, 1000)).toEqual([]);
  });

  it('решту сторінок до стелі 5000 віддає разом', () => {
    expect(remainingArticlePages(2500, 1000)).toEqual([2, 3]);
    expect(remainingArticlePages(12000, 1000)).toEqual([2, 3, 4, 5]);
  });
});

describe('takeWithinCap', () => {
  it('добирає сторінку, поки стеля попереду', () => {
    expect(takeWithinCap(1000, [1, 2, 3], 5000)).toEqual({ items: [1, 2, 3], capped: false });
  });

  it('обрізає сторінку рівно на 5000 і далі нічого не бере', () => {
    const page = Array.from({ length: 1000 }, (_, i) => i);
    const cut = takeWithinCap(4500, page, OEM_ARTICLE_CAP);
    expect(cut.items).toHaveLength(500);
    expect(cut.capped).toBe(true);
    expect(takeWithinCap(OEM_ARTICLE_CAP, page)).toEqual({ items: [], capped: true });
  });
});

describe('cache frais 30 jours', () => {
  const now = Date.parse('2026-09-29T12:00:00Z');

  it('un enregistrement de 30 jours moins une milliseconde est frais', () => {
    const created = new Date(now - OEM_CACHE_TTL_MS + 1);
    expect(isOemCacheFresh(created, now)).toBe(true);
    expect(cacheVerdict({ createdAt: created, numbers: ['12345A'] }, now)).toBe('ready');
  });

  it('un enregistrement de 30 jours est périmé et n’est pas servi', () => {
    const created = new Date(now - OEM_CACHE_TTL_MS);
    expect(isOemCacheFresh(created, now)).toBe(false);
    expect(cacheVerdict({ createdAt: created, numbers: ['12345A'] }, now)).toBe('stale');
  });

  it('absence de ligne ou payload illisible = miss', () => {
    expect(cacheVerdict(null, now)).toBe('miss');
    expect(cacheVerdict({ createdAt: new Date(now), numbers: 'nope' }, now)).toBe('miss');
  });
});

describe('un seul kType à la fois', () => {
  it('un nouveau kType remplace le zbir en cours, le même le laisse', () => {
    expect(oemBuildAction(null, 101)).toBe('start');
    expect(oemBuildAction(101, 101)).toBe('keep');
    expect(oemBuildAction(101, 202)).toBe('replace');
  });

  it('une annulation n’est pas une erreur TecDoc', () => {
    const signal = AbortSignal.abort(new OemBuildCancelled());
    expect(isOemBuildCancelled(new OemBuildCancelled(), signal)).toBe(true);
    expect(isOemBuildCancelled(new Error('TecDoc HTTP 500'))).toBe(false);
  });
});
