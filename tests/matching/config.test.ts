import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { getMatchingConfig, __resetMatchingConfig } from '../../lib/matching/config';

const FLAG_VARS = [
  'MATCHING_MODE', 'MATCHING_V2', 'MATCHING_V3', 'MATCHING_V4', 'MATCHING_V4_NO_TOLERANT',
  'MATCHING_ENGINE_STRICT', 'MATCHING_OE_MULTI', 'MATCHING_BRIDGE_SHAFER_ONLY', 'MATCHING_OE_GATE',
  'MATCHING_OWN_LINK_STRICT', 'MATCHING_STRICT_SCOPED', 'MATCHING_T2_GATE', 'BRAKE_VARIANT_FILTER',
];
const saved = new Map(FLAG_VARS.map(v => [v, process.env[v]]));
const clearFlags = () => { for (const v of FLAG_VARS) delete process.env[v]; };

beforeEach(() => { clearFlags(); __resetMatchingConfig(); });
afterAll(() => {
  for (const [v, val] of saved) { if (val == null) delete process.env[v]; else process.env[v] = val; }
  __resetMatchingConfig();
});

describe('config matching — préréglages MATCHING_MODE', () => {
  it('défaut (MODE absent) = v4_0 : chips ON, gates strictScoped/t2 OFF', () => {
    const c = getMatchingConfig();
    expect(c.mode).toBe('v4_0');
    expect(c.v2).toBe(true);
    expect(c.v3).toBe(true);
    expect(c.v4).toBe(true);
    expect(c.engineStrict).toBe(true);
    expect(c.bridgeShaferOnly).toBe(true);
    expect(c.brakeVariantFilter).toBe(true);
    expect(c.oeMulti).toBe(false);
    expect(c.strictScoped).toBe(false);
    expect(c.t2Gate).toBe(false);
    expect(c.oeGate).toBe(false);
    expect(c.ownLinkStrict).toBe(false);
  });

  it('v4_1 = v4_0 + strictScoped + t2Gate, chips CONSERVÉ (verdict R3)', () => {
    process.env.MATCHING_MODE = 'v4_1';
    const c = getMatchingConfig();
    expect(c.strictScoped).toBe(true);
    expect(c.t2Gate).toBe(true);
    expect(c.brakeVariantFilter).toBe(true);
    expect(c.oeMulti).toBe(false); // inchangé par rapport à v4_0
  });

  it('v4_2 est réservé → throw au boot', () => {
    process.env.MATCHING_MODE = 'v4_2';
    expect(() => getMatchingConfig()).toThrow(/v4_2/);
  });

  it('mode inconnu → throw explicite', () => {
    process.env.MATCHING_MODE = 'v9_9';
    expect(() => getMatchingConfig()).toThrow(/inconnu/);
  });

  it('les flags individuels restent des overrides debug par-dessus le préréglage', () => {
    process.env.MATCHING_OE_MULTI = 'on';
    expect(getMatchingConfig().oeMulti).toBe(true);
  });

  it('ownLinkStrict est mort : forcé OFF même si demandé (85% de collatéral)', () => {
    process.env.MATCHING_OWN_LINK_STRICT = 'on';
    expect(getMatchingConfig().ownLinkStrict).toBe(false);
  });

  it('un flag vide ou absent conserve la valeur du préréglage', () => {
    process.env.MATCHING_T2_GATE = '';
    expect(getMatchingConfig().t2Gate).toBe(false);
    process.env.MATCHING_MODE = 'v4_1';
    __resetMatchingConfig();
    expect(getMatchingConfig().t2Gate).toBe(true);
  });
});
