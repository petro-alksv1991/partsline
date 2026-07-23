/**
 * MATCHING CONFIG — source UNIQUE de la configuration de matching (sprint E, DRY).
 * Remplace les ~12 lectures `process.env.MATCHING_*` / `BRAKE_VARIANT_FILTER` éparpillées dans lib/matching.
 * Résolu UNE fois (mémoïsé) — jamais relu par requête.
 *
 * `MATCHING_MODE` = préréglage : 'v4_0' (prod actuel, défaut si absent) | 'v4_1' (+ gates) | 'v4_2' (réservé Q5,
 * throw au boot). Les `MATCHING_*` individuels restent des OVERRIDES DEBUG optionnels par-dessus le préréglage.
 * → MODE absent + flags DO présents = byte-identique (legacy) ; MODE='v4_0' + zéro flag = byte-identique.
 *
 * L'auth de l'endpoint explain (`MATCHING_EXPLAIN_*`) vit dans un sous-bloc SÉPARÉ `explain` — HORS des booléens
 * de préréglage (ce n'est pas un flag de verdict). Le secret n'est JAMAIS loggé.
 */
export interface MatchingConfig {
  mode: string;
  v2: boolean; v3: boolean; v4: boolean; v4NoTolerant: boolean;
  engineStrict: boolean; oeMulti: boolean; bridgeShaferOnly: boolean;
  oeGate: boolean; ownLinkStrict: boolean;             // DÉPRÉCIÉS/morts (forcés/déconseillés — cf. validate)
  strictScoped: boolean; t2Gate: boolean; brakeVariantFilter: boolean;
  explain: { enabled: boolean; secret: string };       // auth endpoint (hors préréglage ; secret jamais loggé)
}

type Preset = Omit<MatchingConfig, 'mode' | 'explain'>;
const PRESETS: Record<string, Preset> = {
  // v4_0 = booléens PROD ACTUELS exactement (chips ON, les 2 nouveaux gates OFF).
  v4_0: { v2: true, v3: true, v4: true, v4NoTolerant: false, engineStrict: true, oeMulti: false, bridgeShaferOnly: true, oeGate: false, ownLinkStrict: false, strictScoped: false, t2Gate: false, brakeVariantFilter: true },
  // v4_1 = v4_0 + gates. R3 (T2_RECONCILIATION) : T2 ne subsume PAS les chips (T2 cache 1 pièce ; les chips
  // désambiguïsent les 213 variantes GÉNUINES) → brakeVariantFilter CONSERVÉ.
  v4_1: { v2: true, v3: true, v4: true, v4NoTolerant: false, engineStrict: true, oeMulti: false, bridgeShaferOnly: true, oeGate: false, ownLinkStrict: false, strictScoped: true, t2Gate: true, brakeVariantFilter: true },
};
const V4_2_MSG = 'MATCHING_MODE=v4_2 est RÉSERVÉ (Q5 non implémenté ce sprint) — ne pas sélectionner. Cf. ROLLOUT_FINAL_LEVERS.md.';

const FLAG_ON = new Set(['on', 'true', '1']);
const parseFlag = (v: string | undefined, cur: boolean): boolean => (v == null || v.trim() === '') ? cur : FLAG_ON.has(v.trim().toLowerCase());

let memo: MatchingConfig | null = null;
let testOverride: Partial<MatchingConfig> | null = null;
let logged = false;

/** Config effective mémoïsée. testOverride (tests) fusionne en surface par-dessus. */
export function getMatchingConfig(): MatchingConfig {
  if (!memo) { memo = resolve(); logOnce(memo); }
  return testOverride ? { ...memo, ...testOverride } : memo;
}

function resolve(): MatchingConfig {
  const mode = (process.env.MATCHING_MODE ?? '').trim() || 'v4_0';
  if (mode === 'v4_2') throw new Error(V4_2_MSG);
  const base = PRESETS[mode];
  if (!base) throw new Error(`MATCHING_MODE inconnu: '${mode}' (attendu v4_0 | v4_1).`);
  const c: MatchingConfig = {
    mode,
    v2: parseFlag(process.env.MATCHING_V2, base.v2),
    v3: parseFlag(process.env.MATCHING_V3, base.v3),
    v4: parseFlag(process.env.MATCHING_V4, base.v4),
    v4NoTolerant: parseFlag(process.env.MATCHING_V4_NO_TOLERANT, base.v4NoTolerant),
    engineStrict: parseFlag(process.env.MATCHING_ENGINE_STRICT, base.engineStrict),
    oeMulti: parseFlag(process.env.MATCHING_OE_MULTI, base.oeMulti),
    bridgeShaferOnly: parseFlag(process.env.MATCHING_BRIDGE_SHAFER_ONLY, base.bridgeShaferOnly),
    oeGate: parseFlag(process.env.MATCHING_OE_GATE, base.oeGate),
    ownLinkStrict: parseFlag(process.env.MATCHING_OWN_LINK_STRICT, base.ownLinkStrict),
    strictScoped: parseFlag(process.env.MATCHING_STRICT_SCOPED, base.strictScoped),
    t2Gate: parseFlag(process.env.MATCHING_T2_GATE, base.t2Gate),
    brakeVariantFilter: parseFlag(process.env.BRAKE_VARIANT_FILTER, base.brakeVariantFilter),
    explain: { enabled: FLAG_ON.has((process.env.MATCHING_EXPLAIN_ENABLED ?? '').trim().toLowerCase()), secret: process.env.MATCHING_EXPLAIN_SECRET ?? '' },
  };
  return validate(c);
}

function validate(c: MatchingConfig): MatchingConfig {
  if (c.ownLinkStrict) { console.warn('MATCHING config: ownLinkStrict DÉPRÉCIÉ/mort (85% de collatéral) → forcé OFF.'); c.ownLinkStrict = false; }
  if (c.oeGate) console.warn('MATCHING config: oeGate est mort (repassé OFF le 21/07, créait des FN) — activation déconseillée.');
  if (!c.v4 && (c.strictScoped || c.t2Gate)) console.warn('MATCHING config: strictScoped/t2Gate sans v4 → SANS EFFET (classifyStockV4 non utilisé).');
  if (!c.v2) console.warn('MATCHING config: v2 OFF → chemin legacy pré-MATCHING_V2 (probablement non voulu en prod).');
  return c;
}

function logOnce(c: MatchingConfig): void {
  if (logged) return; logged = true;
  const safe = { mode: c.mode, v2: c.v2, v3: c.v3, v4: c.v4, v4NoTolerant: c.v4NoTolerant, engineStrict: c.engineStrict, oeMulti: c.oeMulti, bridgeShaferOnly: c.bridgeShaferOnly, oeGate: c.oeGate, ownLinkStrict: c.ownLinkStrict, strictScoped: c.strictScoped, t2Gate: c.t2Gate, brakeVariantFilter: c.brakeVariantFilter, explainEnabled: c.explain.enabled };
  // eslint-disable-next-line no-console
  console.log('MATCHING config résolu:', JSON.stringify(safe));   // JAMAIS le secret
}

/** Bloc effectiveConfig pour l'endpoint explain (secret exclu). */
export function effectiveConfigPublic(): Omit<MatchingConfig, 'explain'> & { explain: { enabled: boolean } } {
  const c = getMatchingConfig();
  return { ...c, explain: { enabled: c.explain.enabled } };
}

// ── Test-only : override PROGRAMMATIQUE (scripts d'audit / sentinelles) — PAS de mutation d'env mid-run ──
export function __setMatchingConfigForTest(partial: Partial<MatchingConfig>): void { testOverride = { ...(testOverride ?? {}), ...partial }; }
export function __resetMatchingConfig(): void { memo = null; testOverride = null; logged = false; }
