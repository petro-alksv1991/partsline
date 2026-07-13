# scripts/ — règle de versionnement (tracké vs jetable)

`scripts/` et `docs/` sont **ignorés par défaut** (`.gitignore`) pour ne pas polluer le repo avec les
audits/analyses one-shot. **Exception** : le **tooling V4 pérenne** est ré-inclus explicitement via des
négations dans `.gitignore`. Cette règle doit survivre aux sessions futures — respecter la liste ci-dessous.

## Trackés (pérennes — pipeline de build + non-régression + doctrine)

**Pipeline de re-build mensuel de l'index V4** (cf. `docs/V4_ROLLOUT_RUNBOOK.md` §5) :
- `v4_build_index.py` — builder v3 : `sku → legacyArticleId` (own-ref branded + jumeaux PRIMARY sans cap
  + canal `own_ref_tolerant`). Lit : `lib/matching/brand-taxonomy.json`, `docs/cross-artifacts/brands_to_map.json`,
  `/tmp/allstock.tsv` (export stock prod), `.env`.
- `shafer_cross_pipeline.py` — dépendance directe du builder (`canon_brand`, `build_oe_lookup`, autonome).
- `v4_gen_brand_taxonomy.py` — génère la doctrine `lib/matching/brand-taxonomy.json` (PRIMARY/AGGREGATOR).
- `v4_gen_runtime_index.py` — génère l'index runtime committé `lib/matching/sku-legacy-index.json`
  (split `skus` / `skusTolerant`) depuis la sortie du builder.

**Suite de non-régression** (`npm run v4:regression`, cf. runbook §1) :
- `v4_regression.sh` — runner une commande (shadow fixtures + assertions PASS/FAIL, exit 0/1).
- `v4_shadow.ts` — compare V3 (`classifyStockBinary`) vs V4 (`classifyStockV4`) sur des véhicules test.
- `v4_fixtures_assert.py` — sentinelles anti-pollution (FE33826D/FM921 absents) + FN cap récupérés + intégrité index.

**Test de fiabilité before/after** (protocole FIGÉ, cf. baseline 2026-07-13) :
- `v4_reliability_run.sh <tag>` — une commande : shadow sur config figée (99 véh × 49 cat,
  `docs/cross-artifacts/v4_reliability_config_FROZEN.json`) + flags prod → rapport + JSON comparable.
- `v4_reliability_report.py <tag> [counts] [diffs]` — taux de confirmation par linkage, candidats FP/FN,
  cardinalité, split Shafer/OE par catégorie → `.md` + `.json`.
- `v4_reliability_compare.py <before.json> <after.json>` — delta ligne à ligne (global + par catégorie).
- Référence figée : `docs/V4_RELIABILITY_baseline_2026-07-13.json` + `v4_reliability_config_FROZEN.json`.

**Donnée trackée** : `docs/cross-artifacts/brands_to_map.json` (mapping marque→dataSupplierId, Phase A, stable —
dépendance-donnée du builder ; les autres artefacts restent locaux).

## Jetables (ignorés — audits/analyses one-shot, artefacts, logs)
- Analyses one-shot : `v4_recheck_nocap.py`, `v4_diff_v1_v2.py`, `v4_recovery_loop.py`, `v4_probe.py`,
  `v4_andrij_*.py`, `v4_guldimann.py`, `v4_coverage_report.py`, et tout `scripts/audit/*`.
- Artefacts de travail : `docs/cross-artifacts/*` (index, caches, rapports intermédiaires) SAUF `brands_to_map.json`.
- `docs/*.md` de session (rapports, échantillons Andrij, dossiers) SAUF `V4_ROLLOUT_RUNBOOK.md`.
- `audit_logs/` (traces API TecDoc + accès DB) — **jamais committé**.

## Ajouter un script pérenne
Ajouter une ligne `!/scripts/<nom>` dans `.gitignore` (section tooling V4) ET l'documenter ici.
Par défaut un nouveau script est **jetable** (ignoré) — ne tracker que ce qui doit tourner en prod/CI.
