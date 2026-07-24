import { describe, it, expect, afterEach } from 'vitest';
import {
  decideProduct, decideBinary, compareDecisions, buildGenericFilter, brandTokens,
  TIER_RANK, type LinkedArticleSet, type StockLike,
} from '../../lib/matching/engine';
import { __setMatchingConfigForTest, __resetMatchingConfig } from '../../lib/matching/config';
import { inCrossIndex, isShaferRef, crossEquivalents, crossIndexSize } from '../../lib/matching/shafer-cross';
import rawCross from '../../lib/matching/shafer-cross.json';

afterEach(() => __resetMatchingConfig());

// ── Fabrique de LinkedArticleSet minimal (aucun réseau) ─────────────────────────
function mkSet(over: Partial<LinkedArticleSet> = {}): LinkedArticleSet {
  return {
    linkedRefs: new Set(),
    artNoIndex: new Map(),
    oeIndex: new Map(),
    oeToConstructors: new Map(),
    oeToGroups: new Map(),
    genArtIds: new Set(),
    artNoToGenerics: new Map(),
    oeToGenerics: new Map(),
    meta: { kType: 1, nodeIds: [], engineIds: [], pArticles: 0, mArticles: 0, mExtra: 0, pages: 1, truncatedHard: false },
    ...over,
  };
}
const prod = (p: Partial<StockLike>): StockLike => ({ id: 1, sku: null, code: null, crossCode: null, title: '', ...p });
const baseCtx = () => ({ allowedConstructors: new Set<number>(), sensitive: false });

// ── decideProduct (4 niveaux, legacy) ───────────────────────────────────────────
describe('decideProduct — hiérarchie LINKED > OE_MULTI > OE_SINGLE > NO_MATCH', () => {
  it('Tier 1 LINKED : n° d\'article propre dans le set, ferme, brandConsistent', () => {
    const set = mkSet({ artNoIndex: new Map([['ABC123', new Set(['FEBI BILSTEIN'])]]) });
    const d = decideProduct(prod({ sku: 'ABC 123', title: 'FEBI Filtre à huile' }), set);
    expect(d.tier).toBe('LINKED');
    expect(d.firm).toBe(true);
    expect(d.visible).toBe(true);
    expect(d.matchedArtNo).toBe('ABC123');
    expect(d.brandConsistent).toBe(true);
  });

  it('Tier 2 OE_MULTI : ≥2 OE partagées via crossCode, jamais ferme', () => {
    const set = mkSet({ oeIndex: new Map([['OE1AAAA', 1], ['OE2BBBB', 3]]) });
    const d = decideProduct(prod({ crossCode: 'OE1AAAA,OE2BBBB,OTHER' }), set);
    expect(d.tier).toBe('OE_MULTI');
    expect(d.firm).toBe(false);
    expect(d.sharedTotal).toBe(2);
  });

  it('Tier 3 OE_SINGLE : exactement 1 OE partagée', () => {
    const set = mkSet({ oeIndex: new Map([['OE1AAAA', 1]]) });
    expect(decideProduct(prod({ crossCode: 'OE1AAAA' }), set).tier).toBe('OE_SINGLE');
  });

  it('Tier 4 NO_MATCH : invisible', () => {
    const d = decideProduct(prod({ sku: 'X1', crossCode: 'Y2' }), mkSet());
    expect(d.tier).toBe('NO_MATCH');
    expect(d.visible).toBe(false);
    expect(d.label).toBeNull();
  });

  it('le propre n° du produit dans crossCode ne compte PAS comme OE (auto-exclusion)', () => {
    const set = mkSet({ oeIndex: new Map([['SKU111', 1]]) });
    // crossCode répète le sku → exclu de la liste d'OE → NO_MATCH (et non OE_SINGLE)
    expect(decideProduct(prod({ sku: 'SKU111', crossCode: 'SKU111' }), set).tier).toBe('NO_MATCH');
  });

  it('compareDecisions ordonne par tier puis sharedTotal desc', () => {
    const set2 = mkSet({ oeIndex: new Map([['OE1AAAA', 1], ['OE2BBBB', 1], ['OE3CCCC', 1]]) });
    const multi3 = decideProduct(prod({ crossCode: 'OE1AAAA,OE2BBBB,OE3CCCC' }), set2);
    const multi2 = decideProduct(prod({ crossCode: 'OE1AAAA,OE2BBBB' }), set2);
    expect(compareDecisions(multi3, multi2)).toBeLessThan(0);
    expect(TIER_RANK.LINKED).toBeLessThan(TIER_RANK.OE_MULTI);
  });
});

// ── brandTokens ─────────────────────────────────────────────────────────────────
describe('brandTokens', () => {
  it('extrait les candidats marque et filtre les stop-words', () => {
    expect(brandTokens('FEBI Filtre à huile')).toEqual(['FEBI']);
    expect(brandTokens('Jeu de plaquettes de frein avant')).toEqual([]);
  });
});

// ── buildGenericFilter (SENSIBLE_V2) ────────────────────────────────────────────
describe('buildGenericFilter', () => {
  it('restreint OE et artNo aux porteurs du generic-id produit ; viable ssi ≥1 artNo', () => {
    const set = mkSet({
      artNoToGenerics: new Map([['ART1', new Set([7])], ['ART2', new Set([99])]]),
      oeToGenerics: new Map([['OEFILTRE1', new Set([7])], ['OEAUTRE1', new Set([99])]]),
    });
    const f = buildGenericFilter(set, [7]);
    expect(f.viable).toBe(true);
    expect(f.oeOk('OEFILTRE1')).toBe(true);
    expect(f.oeOk('OEAUTRE1')).toBe(false);  // OE d'un sous-composant d'un autre type → exclue
    expect(f.artNoOk('ART1')).toBe(true);
    expect(f.artNoOk('ART2')).toBe(false);
  });

  it('non viable quand aucun article du type produit dans le set (gard)', () => {
    expect(buildGenericFilter(mkSet(), [7]).viable).toBe(false);
  });
});

// ── decideBinary — le commutateur binaire de prod ───────────────────────────────
describe('decideBinary — chemins de décision', () => {
  it('LINKED : n° propre dans le set lié (toujours prioritaire)', () => {
    const set = mkSet({ artNoIndex: new Map([['ABC123', new Set(['MANN'])]]) });
    expect(decideBinary(prod({ sku: 'ABC-123' }), set, baseCtx())).toEqual({ compatible: true, reason: 'LINKED' });
  });

  it('engineStrict : ni LINKED ni pont → caché même avec OE partagée', () => {
    const set = mkSet({ oeIndex: new Map([['OEX99999', 1]]), oeToConstructors: new Map([['OEX99999', new Set([5])]]) });
    const d = decideBinary(prod({ crossCode: 'OEX99999' }), set, { ...baseCtx(), allowedConstructors: new Set([5]), engineStrict: true });
    expect(d.compatible).toBe(false);
  });

  describe('fallback non curé', () => {
    it('OE_BRAND : OE partagée d\'un constructeur autorisé', () => {
      const set = mkSet({ oeToConstructors: new Map([['OEX99999', new Set([5])]]) });
      __setMatchingConfigForTest({ v3: false });
      const d = decideBinary(prod({ crossCode: 'OEX99999' }), set, { ...baseCtx(), allowedConstructors: new Set([5]) });
      expect(d).toEqual({ compatible: true, reason: 'OE_BRAND' });
    });

    it('catégorie sensible : IAM_XREF interdit → caché sans OE constructeur', () => {
      __setMatchingConfigForTest({ v3: false });
      const set = mkSet({ artNoIndex: new Map([['OEX99999', new Set(['TRW'])]]) });
      const d = decideBinary(prod({ crossCode: 'OEX99999' }), set, { ...baseCtx(), sensitive: true });
      expect(d.compatible).toBe(false);
    });

    it('catégorie non sensible : IAM_XREF accepté (OE ∈ artNoIndex, non court-numérique)', () => {
      __setMatchingConfigForTest({ v3: false });
      const set = mkSet({ artNoIndex: new Map([['OEX99999', new Set(['TRW'])]]) });
      const d = decideBinary(prod({ crossCode: 'OEX99999' }), set, baseCtx());
      expect(d).toEqual({ compatible: true, reason: 'IAM_XREF' });
    });

    it('IAM_XREF rejette les refs courtes purement numériques (≤6) — anti-collision', () => {
      __setMatchingConfigForTest({ v3: false });
      const set = mkSet({ artNoIndex: new Map([['647945', new Set(['PURFLUX'])]]) });
      const d = decideBinary(prod({ crossCode: '647945' }), set, baseCtx());
      expect(d.compatible).toBe(false);
    });

    it('oeMulti : exige ≥2 OE constructeur distinctes', () => {
      __setMatchingConfigForTest({ v3: false });
      const one = mkSet({ oeToConstructors: new Map([['OEX99999', new Set([5])]]) });
      const two = mkSet({ oeToConstructors: new Map([['OEX99999', new Set([5])], ['OEY88888', new Set([5])]]) });
      const ctx = { ...baseCtx(), allowedConstructors: new Set([5]), oeMulti: true };
      expect(decideBinary(prod({ crossCode: 'OEX99999' }), one, ctx).compatible).toBe(false);
      expect(decideBinary(prod({ crossCode: 'OEX99999,OEY88888' }), two, ctx).compatible).toBe(true);
    });
  });

  describe('catégorie curée (filtre generic viable) — STRICT', () => {
    const curatedSet = () => mkSet({
      artNoToGenerics: new Map([['ART1', new Set([7])]]),
      oeToGenerics: new Map([['OEFILTREX1', new Set([7])], ['647945', new Set([7])]]),
    });

    it('OE ∈ OE-set du type produit → OE_BRAND (sans info marque, non gaté)', () => {
      __setMatchingConfigForTest({ v3: true });
      const set = curatedSet();
      const f = buildGenericFilter(set, [7]);
      const d = decideBinary(prod({ crossCode: 'OEFILTREX1' }), set, { ...baseCtx(), filter: f });
      expect(d).toEqual({ compatible: true, reason: 'OE_BRAND' });
    });

    it('refuse les OE courtes purement numériques (collision VALEO 715635/647945)', () => {
      __setMatchingConfigForTest({ v3: true });
      const set = curatedSet();
      const f = buildGenericFilter(set, [7]);
      const d = decideBinary(prod({ crossCode: '647945' }), set, { ...baseCtx(), filter: f });
      expect(d.compatible).toBe(false);
    });

    it('gate constructeur V3 : OE d\'un groupe étranger au véhicule → caché', () => {
      __setMatchingConfigForTest({ v3: true });
      const set = mkSet({
        artNoToGenerics: new Map([['ART1', new Set([7])]]),
        oeToGenerics: new Map([['OEVOLVOX1', new Set([7])]]),
        oeToGroups: new Map([['OEVOLVOX1', new Set(['VOLVO'])]]),
      });
      const f = buildGenericFilter(set, [7]);
      const ctxVag = { ...baseCtx(), filter: f, vehicleGroups: new Set(['VAG']) };
      expect(decideBinary(prod({ crossCode: 'OEVOLVOX1' }), set, ctxVag).compatible).toBe(false);
      // même OE, véhicule VOLVO → passe
      const ctxVolvo = { ...baseCtx(), filter: f, vehicleGroups: new Set(['VOLVO']) };
      expect(decideBinary(prod({ crossCode: 'OEVOLVOX1' }), set, ctxVolvo).compatible).toBe(true);
    });

    it('IAM_XREF est INTERDIT en catégorie curée (même non sensible)', () => {
      __setMatchingConfigForTest({ v3: true });
      const set = mkSet({
        artNoIndex: new Map([['CF116XYZ', new Set(['MANN'])]]),
        artNoToGenerics: new Map([['ART1', new Set([7])]]),
        oeToGenerics: new Map(),
      });
      const f = { ...buildGenericFilter(set, [7]), viable: true }; // force viable pour isoler le point
      const d = decideBinary(prod({ crossCode: 'CF116XYZ' }), set, { ...baseCtx(), filter: f });
      expect(d.compatible).toBe(false);
    });
  });

  describe('pont V3 (cross-référence Shafer, données réelles du JSON)', () => {
    // Réfs réelles tirées du fichier embarqué — le test s'auto-adapte au contenu.
    const shaferRef = Object.keys(rawCross as Record<string, string[]>)[0];
    const equivalents = (rawCross as Record<string, string[]>)[shaferRef];

    it('le fichier de cross-réf est chargé et inversé', () => {
      expect(crossIndexSize()).toBeGreaterThan(1000);
      expect(inCrossIndex(shaferRef)).toBe(true);
      expect(isShaferRef(shaferRef)).toBe(true);
      const eq = crossEquivalents(shaferRef);
      expect(eq.has(shaferRef)).toBe(false);           // auto-exclu
      for (const e of equivalents) expect(eq.has(e)).toBe(true);
    });

    it('Shafer + équivalent LIÉ → LINKED_BRIDGE', () => {
      __setMatchingConfigForTest({ v3: true });
      const set = mkSet({ artNoIndex: new Map([[equivalents[0], new Set(['MANN'])]]) });
      const d = decideBinary(prod({ sku: shaferRef, title: 'SHAFER pièce' }), set,
        { ...baseCtx(), bridgeShaferOnly: true });
      expect(d).toEqual({ compatible: true, reason: 'LINKED_BRIDGE' });
    });

    it('Shafer sans équivalent lié → caché (pas de fall-through OE)', () => {
      __setMatchingConfigForTest({ v3: true });
      const d = decideBinary(prod({ sku: shaferRef, title: 'SHAFER pièce' }), mkSet(),
        { ...baseCtx(), bridgeShaferOnly: true });
      expect(d.compatible).toBe(false);
    });

    it('bridgeShaferOnly : produit NON-Shafer présent dans le crossIndex → caché (pas de fuite OE_BRAND)', () => {
      __setMatchingConfigForTest({ v3: true });
      const nonShaferMember = equivalents.find(e => inCrossIndex(e) && !isShaferRef(e));
      if (!nonShaferMember) return; // structure de données sans équivalent non-clé → cas non testable
      // même avec une OE constructeur qui matcherait en fallback, le pont tranche AVANT
      const set = mkSet({ oeToConstructors: new Map([['OEX99999', new Set([5])]]) });
      const d = decideBinary(prod({ sku: nonShaferMember, crossCode: 'OEX99999', title: 'MANN pièce' }), set,
        { ...baseCtx(), allowedConstructors: new Set([5]), bridgeShaferOnly: true });
      expect(d.compatible).toBe(false);
    });
  });
});
