import { describe, it, expect } from 'vitest';
import { couldMatch, T2_DIM_TOL_MM, isT2Slug } from '../../lib/matching/t2-gate';
import type { BrakeCrit } from '../../lib/matching/brake-variants';

const crit = (c: Partial<BrakeCrit>): BrakeCrit => ({ axle: null, disc: null, l: null, w: null, h: null, ...c });

describe('T2 gate — couldMatch (±4mm, négatif-only)', () => {
  it('la tolérance documentée est bien ±4mm (variante éprouvée, PAS ±0.5)', () => {
    expect(T2_DIM_TOL_MM).toBe(4);
  });

  it('essieu discordant → jamais la même pièce', () => {
    expect(couldMatch(crit({ axle: 'AV', disc: 280 }), crit({ axle: 'AR', disc: 280 }), 4)).toBe(false);
  });

  it('essieu inconnu d\'un côté → non discriminant (fail-open par dimension)', () => {
    expect(couldMatch(crit({ axle: null, disc: 280 }), crit({ axle: 'AV', disc: 280 }), 4)).toBe(true);
  });

  it('Ø disque dans la tolérance → même variante plausible ; au-delà → cachable', () => {
    expect(couldMatch(crit({ disc: 280 }), crit({ disc: 284 }), 4)).toBe(true);
    expect(couldMatch(crit({ disc: 280 }), crit({ disc: 285 }), 4)).toBe(false);
  });

  it('cas SB24008 : L102 vs plage 137-172 → mismatch dur', () => {
    const sku = crit({ l: 102, h: 50 });
    expect(couldMatch(sku, crit({ l: 137, h: 50 }), 4)).toBe(false);
    expect(couldMatch(sku, crit({ l: 105, h: 52 }), 4)).toBe(true); // borne ±4 respectée sur les 2 dims
  });

  it('AUCUNE dimension partagée → pas de preuve → false (le fail-open se joue plus haut)', () => {
    expect(couldMatch(crit({ disc: 280 }), crit({ l: 140, w: 60 }), 4)).toBe(false);
  });

  it('une dim partagée concordante suffit, une discordante coule tout', () => {
    expect(couldMatch(crit({ l: 140, w: 60 }), crit({ l: 141 }), 4)).toBe(true);
    expect(couldMatch(crit({ l: 140, w: 60 }), crit({ l: 141, w: 80 }), 4)).toBe(false);
  });

  it('périmètre du gate limité au freinage', () => {
    expect(isT2Slug('plaquettes-de-frein')).toBe(true);
    expect(isT2Slug('disques-de-frein')).toBe(true);
    expect(isT2Slug('filtres-air')).toBe(false);
  });
});
