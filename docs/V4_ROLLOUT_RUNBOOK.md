# V4 — Runbook de bascule (jour J) + re-build mensuel — 2026-07-12

Document opérationnel. **La bascule reste un GO séparé**, conditionnée au **verdict Andrij** (V4 net-positif ?).
Rien ici ne s'exécute automatiquement. Aucun Force Rebuild sans validation.

## 0. Prérequis AVANT tout GO de bascule
- ✅ **Verdict Andrij** sur l'échantillon (`docs/V4_ANDRIJ_FACING.md`) : le taux de vrais FN (P1) est acceptable,
  le taux de FP V3 retirés (P2) confirme le gain de précision. Sinon → NE PAS basculer (garder V3 + overrides).
- ✅ **Réconciliation upstream** : `feature/matching-v4` est basée sur `feature/tecdoc-integration` (fork), en
  **retard ~40 commits sur `upstream/main`** (route.ts, product-sale…). Le code V4 est mergé d'abord dans
  tecdoc-integration (fast-forward). La divergence upstream se règle **au moment de la future PR
  tecdoc-integration → main** : après ce merge, **re-résoudre les conflits éventuels sur `route.ts`
  (branche V4 vs product-sale) PUIS re-lancer `npm run v4:regression`** — les 13 assertions doivent RE-PASSER
  sur le code réconcilié avant tout déploiement (le merge upstream peut avoir déplacé la logique du route).
- ✅ **Gate par catégorie implémenté** (⚠ le flag `MATCHING_V4` actuel est **GLOBAL** — toutes catégories à la
  fois). Pour une bascule progressive, ajouter d'abord un gate `MATCHING_V4_CATEGORIES` (liste blanche de slugs)
  dans `route.ts` : `const v4on = MATCHING_V4() && v4CategoriesAllow(sub||slug)`. **Sans ce gate, la bascule est
  tout-ou-rien.**

## 1. Pré-flight (jour J, avant activation)
1. **`npm run v4:regression`** → **toutes assertions PASS** (sentinelles anti-pollution + FN cap + intégrité index).
   Si un seul FAIL → STOP.
2. **Couverture complète** (`/matching-health`, section Couverture V4) : vérifier que
   `v4_pair_primary + v4_pair_tolerant + v3_fallback + excluded_chemistry = total stock` (aucun produit « perdu »).
   Les `v3_fallback` restent affichés via V3 (PAS masqués) — c'est le point I8. Exporter le CSV pour trace.
3. **Produits actifs hors catégories fonctionnelles = 0** : aucun produit actif+en-stock dans une catégorie ni
   V4-résolue ni v3_fallback ni chimie (sinon il serait invisible). Contrôle : la somme §1.2 == `COUNT(*) actifs en stock`.
4. **VIS quota** (`/visquota`) sain : V4 n'ajoute pas d'appel VIS (cache plaque→kType inchangé), mais vérifier
   la marge avant tout pic de trafic.
5. **`getVersion` TecDoc == version de build de l'index** (`meta.resolutionVersion` cohérent avec le dernier build).

## 2. Activation
- **Ordre recommandé** (si gate par catégorie) : d'abord les **catégories moteur-spécifiques / filtres**
  (carburant, huile, air, habitacle) où le gain de précision V4 est le mieux prouvé et le risque FN le plus bordé ;
  puis **plateforme** (freins, roulements, suspension) après 48 h sans incident ; chimie = inchangée (universel).
- Activation = poser `MATCHING_V4=on` (+ `MATCHING_V4_CATEGORIES=<slugs>` si gate). **Vérifier le log de startup** :
  `MATCHING_V2: ON · … · V4: ON`.
- `own_ref_tolerant` : actif par défaut. Si PROD_VERIFY révèle des FP dus à ce canal ref-only → le couper SEUL
  avec `MATCHING_V4_NO_TOLERANT=on` (le reste de V4 reste actif).

## 3. PROD_VERIFY (post-bascule, sur la VRAIE prod)
- Rejouer les **fixtures en prod** (mêmes 6 véhicules) : sentinelles absentes, 3 FN présents, **trio Mégane**
  (101654 absent via denylist, FM834 présent via allowlist, FCS921 absent). Doit correspondre au shadow.
- **Spot-check end-to-end** 5-10 plaques réelles (parcours utilisateur) : les produits attendus s'affichent,
  pas de catégorie vidée à tort.
- **Compteurs** : nombre de produits affichés par catégorie vs pré-bascule — une chute massive inattendue sur une
  catégorie plateforme = signal FN.
- Surveiller **24-48 h** : taux d'erreur `/api/category/products`, latence (l'appel combiné ajoute P + n×M chunkés),
  quota VIS, retours Andrij/support « pièce manquante ».

## 4. Critères de ROLLBACK (→ `MATCHING_V4=off`, instantané, restaure V3)
- Retours terrain « pièce compatible non affichée » (FN) sur une catégorie → rollback de CETTE catégorie
  (retirer son slug de `MATCHING_V4_CATEGORIES`) ou global.
- Chute > seuil du nombre de produits affichés sur une catégorie plateforme (freins/roulements) sans explication.
- Pic d'erreurs ou de latence sur le route (échec appel combiné TecDoc).
- Anomalie quota VIS.
- **Rollback = mettre le flag off.** Flag off = V3 strictement inchangé, effet immédiat (pas de rebuild du matching).
  Les FP ponctuels résiduels restent gérables par `productKtypeOverride` (denylist), sans rollback global.

## 5. Re-build mensuel de l'index (dérive TecDoc)
**Déclencheur** : changement de `getPegasusVersionInfo2().dataVersion` (mensuel). Un job (cron/CI) le vérifie
hebdomadairement ; sur changement :
1. Export du stock prod actif → `/tmp/allstock.tsv`.
2. `python3 scripts/v4_build_index.py` (builder v3 : identité primaire complète + own_ref_tolerant).
3. `python3 scripts/v4_gen_runtime_index.py` → nouvel `lib/matching/sku-legacy-index.json`
   (nouveau `resolutionVersion` → cache V4 `s4-{tecdocVersion}-{resolutionVersion}` invalidé naturellement).
4. **`npm run v4:regression`** → **doit PASSER**. Si FAIL (nouvelle pollution primaire, sentinelle qui casse) →
   **BLOQUER le déploiement**, investiguer (nouveau pollueur à reclasser dans `brand-taxonomy.json` ?).
5. Commit du nouvel index + PR + deploy (flag reste dans son état courant).
- **Effet attendu** au fil des mois : couverture `v4_pair` monte, population `v3_fallback` **décroît**
  (surveiller sur `/matching-health`). Si elle stagne/monte → signal d'un problème de résolution.

## 6. Invariants à ne jamais violer
- Flag off = neutralité stricte (V3 inchangé). Toute PR V4 reste **draft/WIP tant qu'Andrij n'a pas validé + PROD_VERIFY OK**.
- Aucun **Force Rebuild** hors procédure. Les overrides (`productKtypeOverride`) restent le **dernier filtre**, inchangés.
- `MATCHING_V4_NO_TOLERANT` = disjoncteur du seul canal ref-only, sans toucher au reste.
