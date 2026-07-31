import { describe, it, expect } from 'vitest';
import { v4PathOf, productIdentity, productOwnIdentity } from '../../lib/matching/v4';
import { decideBinary, type LinkedArticleSet, type StockLike } from '../../lib/matching/engine';
import rawIndex from '../../lib/matching/sku-legacy-index.json';

/**
 * PRÉMISSE DU CHARGEMENT PARESSEUX DE crossCode (app/api/search/results/route.ts).
 * La route ne charge plus crossCode pour tout le stock : elle décide d'abord le CHEMIN de chaque produit
 * (v4PathOf), puis ne charge crossCode que pour les non-v4_pair. Ces tests verrouillent ce qui rend la
 * substitution sûre : le routage et l'identité pair-based sont INSENSIBLES à crossCode, et une décision
 * v4_pair (LINKED) l'est aussi. Si quelqu'un fait un jour lire crossCode à ces fonctions, ces tests cassent.
 */
type Idx = { chemicalCats: string[]; skus: Record<string, number[]>; skusTolerant?: Record<string, number[]> };
const IDX = rawIndex as unknown as Idx;

// crossCode réaliste (format du stock : « MARQUE: ref, MARQUE: ref, … », plusieurs milliers de caractères)
const FAT_CROSS = Array.from({ length: 60 }, (_, i) => `MANN-FILTER: WK ${8000 + i}/${i}`).join(', ');
const withCross = (p: StockLike, cc: string | null): StockLike => ({ ...p, crossCode: cc });
const prod = (sku: string): StockLike => ({ id: 1, sku, code: null, crossCode: null, title: 'X' });

const SAMPLE_SKUS = Object.keys(IDX.skus).slice(0, 300);
const SLUGS = ['filtres-air', 'plaquettes-de-frein', 'filtres-huiles', IDX.chemicalCats[0], 'slug-inexistant'];

describe('crossCode lazy-load — invariants de routage', () => {
  it('v4PathOf donne le MÊME chemin avec ou sans crossCode (tout l\'échantillon × tous les slugs)', () => {
    for (const sku of SAMPLE_SKUS) {
      for (const slug of SLUGS) {
        const a = v4PathOf(withCross(prod(sku), null), slug);
        const b = v4PathOf(withCross(prod(sku), FAT_CROSS), slug);
        expect(b.path).toBe(a.path);
        expect(b.primary).toEqual(a.primary);
        expect(b.tolerant).toEqual(a.tolerant);
      }
    }
  });

  it('un SKU inconnu de l\'index reste v3_fallback même avec un crossCode riche (jamais « sauvé » par lui)', () => {
    expect(v4PathOf(withCross(prod('REF-INEXISTANTE-XYZ-000'), FAT_CROSS), 'filtres-air').path).toBe('v3_fallback');
  });

  it('productIdentity / productOwnIdentity ignorent crossCode', () => {
    for (const sku of SAMPLE_SKUS.slice(0, 100)) {
      expect(productIdentity(withCross(prod(sku), FAT_CROSS))).toEqual(productIdentity(withCross(prod(sku), null)));
      expect(productOwnIdentity(withCross(prod(sku), FAT_CROSS))).toEqual(productOwnIdentity(withCross(prod(sku), null)));
    }
  });

  it('le partitionnement de la route (v4_pair vs à-charger) couvre 100% du stock, sans intersection', () => {
    const pair: string[] = [], lazy: string[] = [];
    for (const sku of SAMPLE_SKUS) {
      (v4PathOf(prod(sku), 'filtres-air').path === 'v4_pair' ? pair : lazy).push(sku);
    }
    expect(pair.length + lazy.length).toBe(SAMPLE_SKUS.length);
    expect(pair.filter(s => lazy.includes(s))).toEqual([]);
    expect(pair.length).toBeGreaterThan(0); // l'optimisation a bien une population à servir
  });
});

describe('crossCode lazy-load — invariance de la décision sur le canal v4_pair', () => {
  const mkSet = (over: Partial<LinkedArticleSet> = {}): LinkedArticleSet => ({
    linkedRefs: new Set(), artNoIndex: new Map(), oeIndex: new Map(), oeToConstructors: new Map(),
    oeToGroups: new Map(), genArtIds: new Set(), artNoToGenerics: new Map(), oeToGenerics: new Map(),
    meta: { kType: 1, nodeIds: [], engineIds: [], pArticles: 0, mArticles: 0, mExtra: 0, pages: 1, truncatedHard: false },
    ...over,
  });

  it('LINKED (n° propre lié) : verdict identique avec crossCode null ou massif', () => {
    const set = mkSet({ artNoIndex: new Map([['ABC123', new Set(['MANN'])]]) });
    const ctx = { allowedConstructors: new Set<number>(), sensitive: false };
    const base = { id: 1, sku: 'ABC-123', code: null, title: 'MANN filtre' };
    expect(decideBinary({ ...base, crossCode: null }, set, ctx)).toEqual({ compatible: true, reason: 'LINKED' });
    expect(decideBinary({ ...base, crossCode: FAT_CROSS }, set, ctx)).toEqual({ compatible: true, reason: 'LINKED' });
  });

  it('CONTRE-ÉPREUVE : hors LINKED, crossCode CHANGE le verdict → il doit rester chargé pour v3_fallback', () => {
    // C'est précisément pourquoi la route ne peut pas se contenter de ne JAMAIS charger crossCode.
    const set = mkSet({ oeToConstructors: new Map([['OEX99999', new Set([5])]]) });
    const ctx = { allowedConstructors: new Set([5]), sensitive: false };
    const base = { id: 1, sku: 'INCONNU-1', code: null, title: 'X' };
    expect(decideBinary({ ...base, crossCode: null }, set, ctx).compatible).toBe(false);
    expect(decideBinary({ ...base, crossCode: 'OEX99999' }, set, ctx).compatible).toBe(true);
  });
});
