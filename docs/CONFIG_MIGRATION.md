# CONFIG MIGRATION — DO env : de 12 flags épars à `MATCHING_MODE` (sprint E)

`lib/matching/config.ts` = source UNIQUE. `MATCHING_MODE` sélectionne un préréglage ; les `MATCHING_*`
individuels restent des **overrides debug** optionnels. Preuves byte-identiques (shadow 10×10, 0 diff) :
MODE absent + flags DO = aujourd'hui ; MODE=v4_0 + zéro flag = aujourd'hui.

## Préréglages
- **`v4_0`** = booléens PROD ACTUELS exactement : v2, v3, v4, engineStrict, bridgeShaferOnly, **brakeVariantFilter** ON ;
  oeMulti, v4NoTolerant, oeGate, ownLinkStrict, strictScoped, t2Gate OFF.
- **`v4_1`** = v4_0 + `strictScoped` + `t2Gate`. **R3 : chips CONSERVÉS** (brakeVariantFilter ON — T2 ne subsume pas
  les chips). ⚠️ `t2Gate` est quasi no-op (1 plaquette cachée @±4mm, cf. T2_RECONCILIATION) : si Ivan veut
  strict-scoped SEUL, ajouter l'override `MATCHING_T2_GATE=off` par-dessus `v4_1`.
- **`v4_2`** = réservé (+ Q5, non implémenté) → **throw au boot** avec message clair.

## Étapes DO (dans l'ordre)

**Étape 1 — figer l'existant (zéro changement de comportement) :**
1. Ajouter `MATCHING_MODE=v4_0`.
2. Déployer. Vérifier le log de boot : `MATCHING config résolu: {"mode":"v4_0",...}` (jamais le secret).
   → byte-identique prouvé (les flags DO existants == v4_0 → aucun effet).

**Étape 2 — nettoyer (les 12 flags deviennent redondants, leurs valeurs sont dans le préréglage) :**
Supprimer de DO : `MATCHING_V2`, `MATCHING_V3`, `MATCHING_V4`, `MATCHING_V4_NO_TOLERANT`,
`MATCHING_ENGINE_STRICT`, `MATCHING_OE_MULTI`, `MATCHING_BRIDGE_SHAFER_ONLY`, `BRAKE_VARIANT_FILTER`,
`MATCHING_OE_GATE`, `MATCHING_OWN_LINK_STRICT`, `MATCHING_STRICT_SCOPED`, `MATCHING_T2_GATE`.
→ byte-identique prouvé (MODE=v4_0 seul == aujourd'hui). **Garder** `MATCHING_EXPLAIN_ENABLED` / `MATCHING_EXPLAIN_SECRET`
(auth endpoint, sous-bloc séparé — hors préréglage).

**Étape 3 — activer les leviers (APRÈS validation Andrij de T2/R2) :**
Passer `MATCHING_MODE=v4_1`. Effet attendu : `strictScoped` −618 affichés (cf. SHADOW_STRICT_SCOPED) ; `t2Gate`
~1 plaquette (cf. SHADOW_T2 v2). Un seul changement d'env (préréglage complet testé, pas de combo invalide).

**Rollback (toute étape) : `MATCHING_MODE=v4_0`.** (Aucune migration à défaire, gates négatif-only.)

## Validation au boot (config.ts)
Combos incohérents → warn (pas de crash) : `ownLinkStrict` on → **forcé off** (déprécié/mort) ; `oeGate` on →
warn (mort) ; `strictScoped`/`t2Gate` sans `v4` → warn (sans effet) ; `v2` off → warn (chemin legacy).

## Note outils
Les 6 scripts d'audit gitignorés (`garde-famille`, `garde-valid`, `prod-fn-generic`, `v3-engine-measure`,
`v3ext-measure`, `validate-recovered`) mutent encore `process.env.MATCHING_V3` en local. La config étant
**mémoïsée**, cette mutation mid-run n'a plus d'effet sur le runtime : ces scripts (stale, hors prod) devraient
passer par `__setMatchingConfigForTest()` s'ils sont ré-exploités. Non bloquant (jamais exécutés en prod ni CI).
Les sentinelles trackées (`v4_parity_sentinels.ts`) utilisent déjà l'override programmatique.
