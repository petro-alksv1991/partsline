import { describe, it, expect } from 'vitest';
import { computeBrakeVariants, filterByVariant, isUncategorized, type BrakeCrit } from '../../lib/matching/brake-variants';
import { extractDimsFromText, toBrakeCrit } from '../../lib/matching/dimension-extract';
import { isUniversalCategory, auditUniversalMismatch, UNIVERSAL_SLUGS } from '../../lib/matching/universal';
import { isBrakeVariantSlug } from '../../lib/matching/brake-variant-facet';

const crit = (c: Partial<BrakeCrit>): BrakeCrit => ({ axle: null, disc: null, l: null, w: null, h: null, ...c });

describe('chips — non-régression du freinage existant (cotes l/w/h)', () => {
  it('les critères SANS od/id se regroupent exactement comme avant', () => {
    const m = new Map<number, BrakeCrit>([
      [1, crit({ axle: 'AV', l: 163.1, w: 67.1 })],
      [2, crit({ axle: 'AV', l: 163.3, w: 67.6 })],   // même variante (±4mm)
      [3, crit({ axle: 'AR', l: 136.9, w: 63.1 })],   // autre essieu
    ]);
    const v = computeBrakeVariants([1, 2, 3], id => m.get(id));
    expect(v).toHaveLength(2);
    expect(v.find(x => x.axle === 'AV')!.productIds.sort()).toEqual([1, 2]);
    expect(v.find(x => x.axle === 'AR')!.productIds).toEqual([3]);
  });

  it('un critère vide reste « non catégorisé » (jamais masqué par un chip)', () => {
    expect(isUncategorized(crit({}))).toBe(true);
    expect(isUncategorized(crit({ od: 64 }))).toBe(false);   // od compte désormais
  });
});

describe('chips — variantes CYLINDRIQUES (filtres huile / carburant)', () => {
  // Cas réel A4 B8 : deux familles de filtres à huile coexistent sur le même véhicule.
  const famA = toBrakeCrit(extractDimsFromText('Diamètre extérieur [mm] 71,5 Diamètre intérieur [mm] 28,6 Hauteur [mm] 141'));
  const famB = toBrakeCrit(extractDimsFromText('Diamètre extérieur (A) - 63 Hauteur (H) - 100 Diamètre intérieur en haut (B) - 28'));

  it('les deux familles forment DEUX chips distincts', () => {
    const m = new Map<number, BrakeCrit>([[1, famA], [2, famB]]);
    const v = computeBrakeVariants([1, 2], id => m.get(id));
    expect(v).toHaveLength(2);
  });

  it('l\'étiquette parle en diamètre, pas en triplet', () => {
    const m = new Map<number, BrakeCrit>([[1, famA]]);
    const [v] = computeBrakeVariants([1], id => m.get(id));
    expect(v.size).toMatch(/^Ø71\.5\/ø28\.6×141$/);
    expect(v.label).toContain('Ø71.5');
  });

  it('le filtre par variante garde les non catégorisés (FN-safe)', () => {
    const m = new Map<number, BrakeCrit>([[1, famA], [2, famB], [3, crit({})]]);
    const [first] = computeBrakeVariants([1, 2, 3], id => m.get(id));
    const kept = filterByVariant([1, 2, 3], first.key, id => m.get(id));
    expect(kept).toContain(3);              // sans cote → toujours affiché
    expect(kept).not.toContain(first.productIds.includes(1) ? 2 : 1);
  });

  it('un diamètre n\'est JAMAIS comparé à une largeur', () => {
    const cyl = toBrakeCrit(extractDimsFromText('Diamètre extérieur (A) - 64 Hauteur (H) - 115'));
    const panneau = toBrakeCrit(extractDimsFromText('Longueur (A) - 64 Largeur (B) - 115 Hauteur (H) - 30'));
    const m = new Map<number, BrakeCrit>([[1, cyl], [2, panneau]]);
    const v = computeBrakeVariants([1, 2], id => m.get(id));
    expect(v).toHaveLength(2);              // cotes de natures différentes → jamais fusionnées
  });
});

describe('catégories à chips', () => {
  it('couvre le freinage ET les familles de filtres visées par la sur-largeur Shafer', () => {
    for (const s of ['plaquettes-de-frein', 'disques-de-frein', 'filtres-air', 'filtre-d-habitacle', 'filtres-huiles', 'filtres-carburant']) {
      expect(isBrakeVariantSlug(s)).toBe(true);
    }
    expect(isBrakeVariantSlug('amortisseur')).toBe(false);
  });
});

describe('universalité — source unique (union slug ∪ id ∪ chimie)', () => {
  it('reconnaît les slugs métier', () => {
    for (const s of UNIVERSAL_SLUGS) expect(isUniversalCategory(s)).toBe(true);
  });

  it('reconnaît les catégories CHIMIQUES, qui étaient filtrées par OE à tort', () => {
    for (const s of ['lave-glace', 'liquide-de-frein', 'liquide-de-refroidissement', 'liquides-de-transmission']) {
      expect(isUniversalCategory(s)).toBe(true);
    }
  });

  it('reconnaît par id quand le slug est inconnu (page plaque, chemin legacy)', () => {
    expect(isUniversalCategory(null, 40)).toBe(true);        // Lubrifiants
    expect(isUniversalCategory('', 98)).toBe(true);          // Essuie-glaces
    expect(isUniversalCategory('plaquettes-de-frein', 99999)).toBe(false);
  });

  it('une pièce mécanique ordinaire n\'est jamais universelle', () => {
    expect(isUniversalCategory('plaquettes-de-frein', 12345)).toBe(false);
    expect(isUniversalCategory('filtres-air')).toBe(false);
  });

  it('audit : signale les désaccords slug ↔ id sans changer la décision', () => {
    expect(auditUniversalMismatch('lave-glace', 12345)).toBe('slug-only');
    expect(auditUniversalMismatch('plaquettes-de-frein', 40)).toBe('id-only');
    expect(auditUniversalMismatch('lubrifiants', 40)).toBeNull();
    expect(auditUniversalMismatch('plaquettes-de-frein', 12345)).toBeNull();
  });
});
