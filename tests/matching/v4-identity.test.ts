import { describe, it, expect } from 'vitest';
import { v4PathOf, productIdentity, productOwnIdentity, isChemicalCategory, V4_RESOLUTION_VERSION } from '../../lib/matching/v4';
import rawIndex from '../../lib/matching/sku-legacy-index.json';

type Idx = { meta: { resolutionVersion: string }; chemicalCats: string[]; skus: Record<string, number[]>; skusOwn?: Record<string, number[]> };
const IDX = rawIndex as unknown as Idx;
const prod = (sku: string) => ({ id: 1, sku, code: null, crossCode: null, title: '' });

describe('V4 — identité pair-based (index embarqué réel)', () => {
  const covered = Object.keys(IDX.skus)[0];
  const chemical = IDX.chemicalCats[0];

  it('la version de résolution de l\'index est exposée (clé d\'invalidation du cache)', () => {
    expect(V4_RESOLUTION_VERSION).toBe(IDX.meta.resolutionVersion);
    expect(V4_RESOLUTION_VERSION.length).toBeGreaterThan(0);
  });

  it('SKU couvert → chemin v4_pair avec identité primaire non vide', () => {
    const r = v4PathOf(prod(covered), 'plaquettes-de-frein');
    expect(r.path).toBe('v4_pair');
    expect(r.primary.length).toBeGreaterThan(0);
  });

  it('catégorie chimique → excluded_chemistry quel que soit le SKU', () => {
    expect(isChemicalCategory(chemical)).toBe(true);
    expect(v4PathOf(prod(covered), chemical).path).toBe('excluded_chemistry');
  });

  it('SKU inconnu de l\'index → v3_fallback (population héritée)', () => {
    expect(v4PathOf(prod('REF-INEXISTANTE-XYZ-000'), 'filtres-air').path).toBe('v3_fallback');
  });

  it('productIdentity normalise la ref avant lookup (tirets/espaces ignorés)', () => {
    const spaced = covered.replace(/^(.{3})/, '$1 -');
    expect(productIdentity(prod(spaced)).primary).toEqual(productIdentity(prod(covered)).primary);
  });

  it('identité PROPRE ⊆ identité primaire (own = articles de la marque du produit)', () => {
    const own = IDX.skusOwn ?? {};
    const withOwn = Object.keys(own).find(k => IDX.skus[k]?.length);
    if (!withOwn) return;
    const ownIds = productOwnIdentity(prod(withOwn));
    const primary = new Set(productIdentity(prod(withOwn)).primary);
    expect(ownIds.length).toBeGreaterThan(0);
    for (const id of ownIds) expect(primary.has(id)).toBe(true);
  });
});
