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

**Gestion des overrides prod — denylist/allowlist** (opérationnel + réversibilité, appliqué le 2026-07-14) :
- `v4_apply_denylist.ts` — applique un/des CSV d'overrides à `productKtypeOverride` (prod DO). **DRY-RUN par défaut**,
  `--apply` pour écrire, **refusé sur localhost**. Résolution ref→productId **normalisée** (index sku+code, strip
  séparateurs/casse). Ne clobber jamais un override existant (convergence tracée sur note). Log host+db (garde-fou).
  `preuve` du CSV → statut+note : `T2_DUR`/`ANDRIJ`→incompatible, `STATUQUO`→compatible.
- `v4_rollback_denylist.ts` — rollback **symétrique** par note (`--source=t2dur|andrij|statuquo`), réverte aussi
  la note de convergence. DRY-RUN défaut, `--apply` pour supprimer.
- `v4_remove_allowlist_pairs.ts` — retrait **ciblé** des paires FE33826D/FM921 de l'allowlist (arbitrage Option B).
- `v4_prod_check_incompatible.ts` — READ-ONLY : repère les paires d'un CSV déjà `incompatible` en prod (règle
  d'exclusion allowlist).
- `v4_allowlist_statuquo.py` — génère l'allowlist STATU-QUO (IND+TP visibles) + annexe d'exclusions (règle a/b/c).
- `v4_andrij_verdicts.py` — génère les vérités terrain Andrij (`ANDRIJ_VERDICTS`) + la denylist ANDRIJ.
- `v4_live_sonde.py` — **re-sonde LIVE** post-bascule via l'app déployée (DB-indépendante) : 12 FP absents,
  FN-cap présents, statu-quo référence présents, FE33826D/FM921 absents. À lancer après `MATCHING_V4=on`.

**Données trackées** :
- `docs/cross-artifacts/brands_to_map.json` (mapping marque→dataSupplierId, Phase A, stable — dépendance du builder).
- **Record des overrides prod du 2026-07-14** (reproductibilité + rollback) : `docs/DENYLIST_T2DUR_2026-07-14.csv`
  (315 T2-dur), `docs/DENYLIST_ANDRIJ_2026-07-14.csv` (12+2 FP Andrij), `docs/ALLOWLIST_STATUQUO_2026-07-14.csv`
  (308 statu-quo), `docs/ALLOWLIST_EXCLUSIONS_2026-07-14.csv`, `docs/ANDRIJ_VERDICTS_2026-07-14.csv`. Journal
  d'opération dans `docs/V4_ROLLOUT_RUNBOOK.md`.

## Jetables (ignorés — audits/analyses one-shot, artefacts, logs)
- Analyses one-shot : `v4_recheck_nocap.py`, `v4_diff_v1_v2.py`, `v4_recovery_loop.py`, `v4_probe.py`,
  `v4_andrij_*.py`, `v4_guldimann.py`, `v4_coverage_report.py`, et tout `scripts/audit/*`.
- Artefacts de travail : `docs/cross-artifacts/*` (index, caches, rapports intermédiaires) SAUF `brands_to_map.json`.
- `docs/*.md` de session (rapports, échantillons Andrij, dossiers) SAUF `V4_ROLLOUT_RUNBOOK.md`.
- `audit_logs/` (traces API TecDoc + accès DB) — **jamais committé**.

## Ajouter un script pérenne
Ajouter une ligne `!/scripts/<nom>` dans `.gitignore` (section tooling V4) ET l'documenter ici.
Par défaut un nouveau script est **jetable** (ignoré) — ne tracker que ce qui doit tourner en prod/CI.
