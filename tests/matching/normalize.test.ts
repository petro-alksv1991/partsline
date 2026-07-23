import { describe, it, expect } from 'vitest';
import { normalizeRef } from '../../lib/matching/normalizeRef';
import { normalize } from '../../lib/oem-match';

// Invariants documentés dans les en-têtes de normalizeRef.ts et oem-match.ts.
describe('normalizeRef / normalize (byte-identiques)', () => {
  it('supprime toute la non-alphanumérique, pas seulement espaces/tirets', () => {
    expect(normalizeRef('06H 903 137 C')).toBe('06H903137C');
    expect(normalizeRef('116 050 0165/HD')).toBe('1160500165HD');
    expect(normalizeRef('WK 820/16')).toBe('WK82016');
  });

  it('est stable sur une ref déjà normalisée et met en majuscules', () => {
    expect(normalizeRef('562103768R')).toBe('562103768R');
    expect(normalizeRef('wk82016')).toBe('WK82016');
  });

  it('renvoie une chaîne vide pour null/undefined/vide', () => {
    expect(normalizeRef(null)).toBe('');
    expect(normalizeRef(undefined)).toBe('');
    expect(normalizeRef('')).toBe('');
  });

  it('normalize (oem-match) reste byte-identique à normalizeRef', () => {
    for (const s of ['06H 903 137 C', '116 050 0165/HD', 'WK 820/16', 'a-b.c/d']) {
      expect(normalize(s)).toBe(normalizeRef(s));
    }
  });
});
