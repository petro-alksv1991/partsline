# Diagnostic — Tambour 183929 vs disques de frein Doblo (kType 119852) — 2026-06-30

> Diagnostic initial : read-only (DB prod + TecDoc). Scripts : `scripts/diag-tambour-183929.ts`.
> **MàJ 2026-06-30 — migration appliquée** (point 2 tranché par Andrij : créer la catégorie). Voir section « Migration appliquée » en fin de doc.

## TL;DR
Deux problèmes **distincts et sans rapport** :
1. **Vrai gap catalogue** : aucun disque de frein avant pour le Doblo en stock (0 affiché). C'est ça, le signalement initial d'Andrij.
2. **Erreur de catégorisation** : le produit 183929 est un **tambour** (pas un disque), rangé dans « disques-de-frein ». Il EST compatible Doblo, mais en tant que tambour.

---

## (a) Disques de frein AVANT du Doblo — VRAI GAP catalogue

- Le Doblo 119852 a bien des **freins à disque à l'avant** (TecDoc node 100032 « Disque de frein » = 315 articles ; node 100626 « Frein à disque » = 837).
- **Catégorie `disques-de-frein` filtrée pour le Doblo → 0 produit affiché** (20 produits en stock dans la catégorie, aucun ne matche le node disque du Doblo).
- Les vrais disques avant Doblo (FEBI **14075** et **40999**, confirmés TecDoc « Disque de frein », liés au Doblo) :
  - `14075` : **absent du stock en tant que disque** — n'apparaît que comme fragment de `crossCode` dans des produits non-disque (kit réparation étrier, filtres).
  - `40999` : **totalement absent** de la DB.
- **Conclusion (a)** : Andrij ne stocke pas les disques avant du Doblo → « disques non affichés » est **correct** (gap catalogue réel), pas un bug de matching.

## (b) Tambour 183929 — mal catégorisé (mais réellement compatible Doblo)

- DB : produit id **4718**, sku **183929**, titre **« Tambour de frein 2 pièces FEBI BILSTEIN 183929 »**, catégorie **`disques-de-frein`** ❌ (actif, stock 5/1).
- TecDoc : `searchType=0 "183929"` → FEBI BILSTEIN 183929, groupe réel = **« Tambour de frein »**. C'est donc bien un **tambour**, pas un disque.
- Compatibilité Doblo : les **9/9 réfs OE FIAT** (60810025, 7569600, 7769850, 60814839, 51903659, 7763353, 51816526, 52015297, 51860868) sont **liées au Doblo, toutes dans le groupe « Tambour de frein »**. → **Andrij a raison : ce tambour est compatible avec son Doblo** (le Doblo a des freins à tambour à l'arrière — node 100033 « Tambour de frein » = 56 art., node 100627 « Frein à tambour » = 410).
- Pourquoi il « apparaît comme disque » : dans la catégorie `disques-de-frein` en **navigation catégorie (sans kType)**, il est listé parmi les disques → confusion. Avec le **filtre véhicule (kType)**, il ne s'affiche **pas** comme disque du Doblo (score OEM sur le node disque = -1) — donc **pas de faux positif dans la vue filtrée**.
- **Aucune catégorie « tambour-de-frein » n'existe** dans le catalogue Andrij (seul `disques-de-frein` existe). C'est un **choix de structure** : soit créer une catégorie tambour, soit regroupement volontaire.

## (c) Recommandations (2 points séparés)

| # | Sujet | Constat | Recommandation |
|---|---|---|---|
| 1 | **Disques avant Doblo** | Gap réel : 14075 absent (comme disque), 40999 absent | **Sourcer** les disques avant Doblo (FEBI 14075 / 40999 ou équivalent) et les catégoriser en `disques-de-frein`. C'est la vraie réponse au signalement. |
| 2 | **Tambour 183929** | Tambour rangé dans `disques-de-frein` ; pas de catégorie tambour | **Décision d'Andrij** : (i) créer une catégorie `tambour-de-frein` (→ nodeId TecDoc 100033) et y déplacer 183929 — il s'afficherait alors correctement pour le Doblo ; OU (ii) garder le regroupement actuel si volontaire. **Ne pas trancher sans Andrij.** |

**Important** : ces deux points sont indépendants. Corriger la catégorie du tambour **ne** fera **pas** apparaître de disque pour le Doblo (le gap disque reste). Et sourcer les disques **ne** corrige **pas** la catégorisation du tambour.

## Annexe — groupes de freinage TecDoc du Doblo (extrait)
`100032 Disque de frein (315)` · `100626 Frein à disque (837)` · `100033 Tambour de frein (56)` · `100627 Frein à tambour (410)` · `100031 Garniture/mâchoire (177)` · `100030 Plaquette (322)` · `100027 Étrier (455)`.

---

## Migration appliquée — catégorie `tambour-de-frein` (2026-06-30)

Décision : créer la catégorie tambour (option (i) du point 2). Scripts :
`scripts/migrate-tambour-de-frein.ts` (migration) + `scripts/verify-tambour-migration.ts` (vérif).

### Étape 1 — Recensement des tambours mal classés (DB prod)
Recherche de TOUS les produits dont `title` **ou** `crossCode` contient `tambour`/`drum`, toutes catégories confondues :

| id | sku | titre | catégorie avant |
|----|-----|-------|-----------------|
| 4718 | 183929 | Tambour de frein 2 pièces FEBI BILSTEIN 183929 | `disques-de-frein` ❌ |

→ **1 seul produit** concerné en stock prod. Aucun autre tambour égaré ailleurs.

### Étape 2 — Création de la catégorie
- `id=168` · `slug=tambour-de-frein` · `name=Tambour de frein`
- `parentId=48` (`freinage`, même parent que `disques-de-frein`)
- `showOnHome=false` (cohérent : les 8 sous-catégories freinage sont toutes `false`)
- `sort=8` (après `capteur-abs`=7)
- `SLUG_NODEID_OVERRIDE['tambour-de-frein'] = [100033]` ajouté dans `lib/category-match.ts`
  (preuve : node TecDoc « Tambour de frein » = 56 art. sur Doblo 119852 ; 9/9 réfs OE FIAT du 183929 liées sous ce node).

### Étape 3 — Recatégorisation
**1 produit migré** : `183929` (id 4718) `disques-de-frein` → `tambour-de-frein`.

### Étape 4 — Vérification post-migration (`verify-tambour-migration.ts`)
- ✅ `resolveNodeIds(Doblo, tambour-de-frein)` → `[100033]` via `override`.
- ✅ **183929 s'affiche** pour le Doblo (kType 119852) sous `tambour-de-frein` (node 100033 = 56 articles, score OEM ≥ 0).
- ✅ `disques-de-frein` ne contient **plus aucun tambour** (0 restant).
- ✅ **Aucune régression** : `disques-de-frein` conserve ses 19 produits en stock (20 → 19, seul le tambour retiré) ; toujours `∅` affiché pour le Doblo (le gap disque avant du point (a) reste intact, indépendant). Détection limitée à `title/crossCode` « tambour »/« drum » → aucun vrai disque déplacé par erreur.

### Tests
- `scripts/test-nodeids-regression.ts` : cas `tambour-de-frein [100033]` (Doblo 119852, ref OE 52015297) ajouté → **TOUS VERTS** (11/11).
- `tsc --noEmit` → 0 erreur. `npm run build` → exit 0.

> Note : le point (a) (gap disques **avant** du Doblo : FEBI 14075/40999 non stockés) reste **non résolu** — c'est un sourcing catalogue, hors périmètre de cette migration.
