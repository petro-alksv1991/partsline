# T2 RECONCILIATION — pourquoi « −8 519 » était faux — 2026-07-23

**Verdict : le gate T2 (±4mm) cache EXACTEMENT 1 plaquette sur toute la grille 99×49. Pas 8 519.**
Le « −8 519 » du premier `SHADOW_T2` était un artefact de mesure : T2 rejetait dimensionnellement des pièces
**jamais affichées** (`NONE`). Réconciliation ci-dessous avec dénominateurs unifiés.

## 🔴 Constat de portée (spec-scope) — T2 évaluait hors de sa cible

Cible spec de T2 = SKU **montrés via proxy/jumeau** (`v4_pair`, own non lié, MAIS lié via jumeau). Le filtre
implémenté était `!ownMatch` (own non lié) — qui inclut aussi les **`NONE`** (own non lié ET jumeau non lié =
**pas affichés du tout**). Arithmétique :

```
335 SKU plaquettes v4_pair en stock × 99 véhicules ≈ 33 165  ← ≈ « 34 919 proxy évalués » du shadow
Sur un véhicule donné, ~326/335 plaquettes ne vont PAS dessus → own∉lié ET jumeau∉lié = NONE (invisible).
Seules ~9/véhicule sont réellement affichées (jumeau lié).
```

Le runtime n'a JAMAIS produit de mauvais verdict (garde `if (ok && t2Hidden…)` dans classifyStockV4 : `ok=false`
pour un NONE → jamais caché). Mais (a) le shadow comptait ces rejets invisibles comme « caché », et (b) le gate
faisait ~34k fetch de critères inutiles sur des SKU invisibles → **bug perf** (→ Workstream P). Correctif
verdict-préservant : `proxies = (pMatch || tMatch) && !ownMatch`. `path_nonproxy_touched = 0` (aucun bridge /
v3_fallback / own-linked touché — la seule fuite était les NONE).

## Réconciliation (dénominateurs unifiés — occ = SKU × véhicule × catégorie)

| population | occ | définition |
|---|--:|---|
| v4_pair freinage (plaquettes+disques) | 35 244 | tout le stock pair-based, ×99 |
| own-non-lié | 34 919 | = « proxy évalués » du shadow ⚠ trompeur |
| **NONE (invisible)** | **34 033** | own∉lié ET jumeau∉lié → **jamais affiché** (le gonflage) |
| **proxy VISIBLE (vraie cible T2)** | **886** | affiché via jumeau/tolerant, own non lié |
| ── fail-open **côté SKU** (dims propres absentes) | 672 | own-absent Shafer non présent en TecDoc + own sans critères |
| ── fail-open côté variantes-liées | 0 | (dims véhicule presque toujours présentes en plaquettes) |
| ── évalué & GARDÉ (dims ≈ variante liée) | 213 | 212 S1 + 1 Shafer — vraies bonnes plaquettes montrées via jumeau |
| ── **caché @±4mm (effet RÉEL de T2)** | **1** | 1 S1, 0 Shafer |

**NET-NEW hides vs prod actuel (chips ON) = 1** (±4mm). `BRAKE_VARIANT_FILTER` ne cache RIEN par défaut (filtre
initié par l'utilisateur) → le net-new EST l'effet T2 brut = 1.

## Sensibilité tolérance (`T2_DIM_TOL_MM`)

| tolérance | caché (occ, visible-proxy) | note |
|---|--:|---|
| ±2 mm | **16** | trop serré = risque FN (variation marque ~3mm) |
| ±4 mm (actuel) | **1** | |
| ±6 mm | **1** | |

Même à ±2mm, T2 ne cache que 16 pièces affichées sur toute la grille.

## Pourquoi T2 est quasi inopérant sur le set AFFICHÉ

1. **97,5 % de la sur-largeur freinage est invisible** (`NONE`) — jamais montrée → rien à cacher.
2. **76 % des proxy visibles fail-open côté SKU** : les plaquettes suspectes (Shafer type SB24008) n'ont PAS
   d'article en TecDoc → aucune dimension propre à comparer → T2 ne peut pas trancher (fail-open = gardé).
3. **Les 24 % évaluables correspondent** (±4mm) aux variantes liées du véhicule → ce sont de **vraies bonnes
   plaquettes** montrées via jumeau, pas de la sur-largeur. T2 les garde (correct).

**Conséquence** : T2, tel qu'implémenté, n'apporte quasi rien sur l'affichage (1 retrait) — la vraie sur-largeur
freinage visible est du **Shafer sans dimensions TecDoc** (fail-open), hors de portée d'un gate dimensionnel.
Le levier utile là reste la **denylist ciblée** (SB24008 déjà denylisté) + le **fichier Shafer** (dimensions).

## Impacts (entrées pour la suite du sprint)

- **Correctif** (commit dédié, verdict-diff-0) : filtre proxy visible → supprime ~34k évaluations inutiles
  (gain perf mesuré en P1) ; `SHADOW_T2` v2 régénéré (≈1 caché) remplace le 8 519.
- **R2** (post-fix) : l'échantillon Andrij doit inclure les **672 fail-open Shafer** (les vrais suspects que T2
  ne peut PAS juger) — c'est là que l'oracle Andrij a de la valeur, pas sur le 1 seul retrait.
- **R3** : T2 ne subsume PAS `BRAKE_VARIANT_FILTER` (T2 cache 1 ; les chips désambiguïsent les variantes
  génuines). → **v4_1 GARDE les chips.**
- **E** : `v4_1` peut inclure `t2Gate` (inoffensif, 1 retrait, sentinel-safe) mais son bénéfice est marginal →
  à documenter honnêtement dans `CONFIG_MIGRATION.md` (T2 = quasi no-op tant que la couverture critères Shafer
  ne s'améliore pas). Décision d'inclusion : Ivan.
