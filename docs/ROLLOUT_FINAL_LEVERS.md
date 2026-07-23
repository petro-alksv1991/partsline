# ROLLOUT — Sprint « Final Levers » (flags activables + Q5 gelé)

Deux flags **activables** (défaut OFF, byte-identique prouvé). Règle : **un seul flag par jour**, mesurer sur
le trafic réel entre chaque, **rollback = repasser le flag OFF** (aucune migration à défaire, aucun état à
nettoyer — les gates sont négatif-only et la couche override du route est inchangée).

## Précédence (rappel, INCHANGÉE côté route)
`denylist > allowlist > T2 > strict-scoped > verdict de base`
Les deux gates sont **négatif-only** (ne peuvent que masquer) → l'allowlist rescousse toujours (classe NRF
320024), la denylist reste finale. Sentinel-safe par direction.

## Ordre d'activation : STRICT_SCOPED → T2

| # | Flag (env DO) | Effet visible attendu | Volume (shadow 99×49) | Rollback |
|---|---|---|---|---|
| 1 | `MATCHING_STRICT_SCOPED=on` | Cache les SKU à identité PROPRE présente montrés via **jumeau seul** (own existe en TecDoc mais non lié). N'affecte PAS les Shafer/aftermarket sans own (couverture préservée). | **−618** affichés (406 hors freinage + 212 plaquettes*). 0 allowlist touché. | `=off` |
| 2 | `MATCHING_T2_GATE=on` | Sur **plaquettes/disques** uniquement, cache les proxy dont les **dimensions propres** ne correspondent à **aucune variante liée** du véhicule (mismatch dur, ex. SB24008). Fail-open total sur donnée absente. | **−8 519** plaquettes (couvre la sur-largeur Shafer freinage). Latence warm ~11ms. | `=off` |

\* Les 212 plaquettes de strict-scoped sont de la **granularité variante (Ø disque)** : avec T2 activé, elles
sont cachées par **preuve dimensionnelle** (`t2_dimension_mismatch`) plutôt que par heuristique. T2 s'exécute
avant strict-scoped → il porte la raison dimensionnelle ; strict-scoped rattrape les fail-open own-présent.

### ⚠️ Avant d'activer T2
Le retrait freinage est **substantiel (8 519)** et couvre bien plus que les 618 de strict-scoped (il attrape
aussi la sur-largeur Shafer own-absent, hors de portée de strict-scoped). **À faire valider par Andrij**
(échantillon dans `docs/SHADOW_T2_<date>.md` §3) avant activation prod. La tolérance est **±4mm** (variante,
pas ±0.5mm — évite les FN par variation de marque) ; ajustable via `T2_DIM_TOL_MM` (lib/matching/t2-gate.ts).

### Cache critères (T2)
Table `ArticleCriteriaCache` (migration `20260722100000`) appliquée **automatiquement au déploiement** (le start
DO exécute `prisma migrate deploy`). Si absente : T2 dégrade en fetch TecDoc (fail-open, jamais de blocage). Cold
possible >1.5s sur gros stock → pré-chauffer les critères freinage dans le pré-warm du set lié si besoin.

## Q5 — ⛔ GELÉ ce sprint (spec pour le prochain, en attente des verdicts Andrij)
Flags planifiés (à créer plus tard, PAS maintenant) pour compléter le planning env DO :
- `MATCHING_Q5=off` — levier POSITIF (ajoute de la visibilité) : accorde un SKU zone-grise du même
  `genericArticleId` quand ses `articleCriteria` matchent TOUS les `linkageCriteria` obligatoires du set lié.
  Scope limité (bras de suspension, roulements, colonnes de direction ~81% couverture). Fail-CLOSED. Sentinel
  ABSOLU : vérifie la denylist AVANT d'accorder.
- `MATCHING_Q5_LOG=off` — journalise chaque octroi (`docs/q5_grants/<date>.csv`) pour rétro-validation Andrij.

Q5 reste OFF/non implémenté tant que le fichier de validation Q5 d'Andrij n'est pas revenu.

## Rebuild mensuel de l'index (Workstream D)
`npm run v4:rebuild-index` (local) ou workflow `.github/workflows/index-rebuild.yml` (cron mensuel → PR contre
`feature/tecdoc-integration`). Secrets repo requis listés dans l'en-tête du workflow. No-op propre si secrets
absents. L'index régénéré doit passer `v4:regression` (bloquant) avant toute PR.
