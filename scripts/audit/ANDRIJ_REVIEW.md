# MATCHING_V2 — livraison & instructions (pousse `feature/tecdoc-integration`)

Push effectué (fast-forward `5a094ba..08e2f9b`, sans force). Branche marker supprimée.

## 1) Lien compare pour la PR

```
https://github.com/FreezyXV/partsline/compare/main...feature/tecdoc-integration
```
(Les 6 commits MATCHING_V2 = `0162f8d → 08e2f9b`, en tête de la branche.)

## 2) Description de PR (prête à coller)

> ## MATCHING_V2 — matching TecDoc linkage-primaire (flag off par défaut)
>
> ### Contexte / cause racine (voir AUDIT_TECDOC.md)
> L'audit a prouvé 42 faux positifs : le matching affichait un produit dès qu'**une seule** réf OE
> (`crossCode`) coïncidait avec le nœud véhicule. Le filtrage véhicule serveur (`linkageTargetId`) est
> correct ; c'est le **modèle de matching client** qui est trop permissif, et le gate anti-FP n'existait
> que sur `/api/category/products` (pas sur la page résultats plaque `/api/search/results`).
>
> ### Doctrine (3 niveaux) — le set d'articles liés serveur = vérité
> Vérité de compatibilité = set d'articles liés TecDoc **P ∪ M** (moteurs), pas « partage OE ».
> - **LINKED** (n° d'article propre ∈ set P∪M) → **« Compatible »** (seul niveau vendu comme sûr)
> - **OE_MULTI** (≥2 OE communes) → **« Compatibilité probable — à vérifier »**
> - **OE_SINGLE** (1 OE) → **« Compatibilité incertaine »**
> - **NO_MATCH** → masqué
>
> Moteurs résolus via `getLinkageTargets type:'P'` (résout VP **et** LCV ; `'V'` est vide pour les LCV).
> `OE_MULTI` reste « à vérifier » et non « compatible » : sinon les FP compresseur (multi-fit, ≥2 OE
> partagées) reviennent.
>
> ### Résultats (DB prod DigitalOcean, TecDoc live)
> - **Test A : 43/43 FP retirés du niveau « Compatible »** (les 42 de l'audit + drift). 0 FP ferme.
> - **Gate client (5 plaques)** : compresseurs/courroies FP → « à vérifier » ; filtres manquants récupérés
>   (troncature `perPage=50` supprimée + **set 'M' +113 articles**, dont filtres Mégane IV liés au moteur seul).
> - **Batch 12 véh × 4 cat : 0 anomalie** ; exotiques (Piaggio/Aixam) dégradent proprement (tout masqué,
>   0 FP) ; LCV couverts via `type:'P'`.
> - `tsc --noEmit` 0 erreur ; `normalizeRef` 8/8.
> - Détails : `IMPLEMENTATION_REPORT.md`, `scripts/audit/{V2_CHECKPOINT,CLIENT_CASES,ANDRIJ_REVIEW,RESULTS_V2}.md`.
>
> ### Périmètre technique
> - `lib/matching/{normalizeRef,engine,cache,apply}.ts` — moteur unique consommé par les 2 routes.
> - Cache versionné `TecdocLinkedSetCache` (`getPegasusVersionInfo2`), SWR, concurrence ≤3, repli robuste.
> - `search/plate` : fallback « montrer tout le stock » supprimé (interdit).
> - Migration Prisma **additive** `20260703140000_add_tecdoc_linked_set_cache` (aucun drop/rename).
>
> ### Activation (rollout progressif)
> 1. Appliquer la migration au déploiement : `npx prisma migrate deploy` (additive, sûre).
> 2. Activer le flag : variable d'env **`MATCHING_V2=on`** (off = comportement legacy strictement inchangé).
> 3. Rendu UI des badges (`compatibility.level` / `compatibility.label`) sur la page résultats + catégorie.
> 4. Calibration Andrij (`ANDRIJ_REVIEW.md`) → promotion éventuelle des « probables » à forte évidence.
>
> **Flag off par défaut → aucun impact prod tant que `MATCHING_V2` n'est pas activé.**

## 3) Cloner la DB prod DO → Postgres Docker local + tester MATCHING_V2

```bash
# 0) Version majeure Postgres = celle de DO (généralement 16). Utilise le MÊME major pour pg_dump/restore.

# 1) Postgres local (Docker) sur le port 5433
docker run --name partsline-local -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=partsline -p 5433:5432 -d postgres:16

# 2) Dump de la prod DO (format custom, sans owner/privilèges)
#    ⚠ NE PAS committer l'URL prod avec mot de passe. Exporte-la en local (shell/1Password), ex. :
#    export PROD_DATABASE_URL='postgresql://doadmin:<MOT_DE_PASSE>@partsline-db-do-user-33885932-0.j.db.ondigitalocean.com:25060/defaultdb?sslmode=require'
pg_dump "$PROD_DATABASE_URL" \
  --no-owner --no-privileges -Fc -f /tmp/partsline-prod.dump

# 3) Restore vers le local
pg_restore --no-owner --no-privileges --clean --if-exists \
  -d "postgresql://postgres:postgres@localhost:5433/partsline" /tmp/partsline-prod.dump

# 4) .env local (⚠ le repo par défaut a DATABASE_URL=localhost + VIS_MOCK=true)
#    DATABASE_URL="postgresql://postgres:postgres@localhost:5433/partsline"
#    MATCHING_V2=on
#    VIS_MOCK=false          # pour résoudre les vraies plaques (sinon garde les kTypes connus)
#    TECDOC_API_KEY / TECDOC_PROVIDER_ID / TECDOC_BASE_URL / VIS_BASE_URL : inchangés

# 5) Créer la table de cache V2 en local (migration additive)
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/partsline" npx prisma migrate deploy

# 6a) Test moteur/décision sur les 5 plaques client (engine direct, rapide)
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/partsline" \
  npx tsx scripts/audit/v2-clientcases.ts   # → ANDRIJ_REVIEW.md régénéré

# 6b) Test des ROUTES avec le flag (flux complet plaque→résultats)
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/partsline" MATCHING_V2=on npm run dev
#   puis POST http://localhost:3000/api/search/results  { "type":"plate", "q":"BV776KW" }
#   comparer avec MATCHING_V2 absent (legacy) sur la même plaque.
```

**Notes**
- Si `pg_dump`/`pg_restore` râle sur la version, lance-les via l'image Docker : `docker run --rm postgres:16 pg_dump …`.
- Les 5 plaques : `BV776KW`(DS5), `EM561AQ`(Cayenne), `EA063ZY`(Mégane IV), `DG503JB`(Transit), `DS914AA`(Vivaro)
  — kTypes déjà en dur dans `v2-clientcases.ts` (pas besoin de VIS pour 6a).
- La base clonée = mêmes produits que prod → mêmes résultats V2 (déjà validés). L'intérêt du local est
  d'exercer **routes + UI** avec le flag avant merge.

Tout est poussé sur `origin/feature/tecdoc-integration`. La PR et le Force Rebuild restent à ta main. 🎯

---

# ANDRIJ_REVIEW.md — révision pièce par pièce (après correctif MATCHING_V2)

Pour chaque véhicule client × catégorie : liste des pièces du stock avec leur **niveau de compatibilité**
après correctif. **Compatible** = lié serveur TecDoc (sûr). **Compatibilité probable / incertaine** =
rapprochement par référence OE (à confirmer). Merci de cocher, par pièce, si le rapprochement est **correct**
(la pièce va bien sur ce véhicule) ou **faux**. Tri : Compatible d'abord, puis probable (mieux → moins).

> _coArticleMax = nb max de réfs OE partagées avec un seul article lié (évidence ; sert à une future
> calibration pour « promouvoir » les probables très évidents — on collecte, on ne calibre pas encore)._

## BV776KW — Citroën DS5 — Filtres (`filtres-air`)
Articles liés TecDoc P∪M = 114+0(M) · stock=351 · **Compatible=1, probable=0, incertaine=1, masqué=349**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatible | Filtre à air FEBI BILSTEIN 109082 | 109082 | n° d'article lié |  |
| Compatibilité incertaine | Filtre à Air Shafer SX2681 | SKU-1781035188908-2252 | 1 OE communes (max 1 sur 1 article) |  |

## BV776KW — Citroën DS5 — Filtres (`filtres-huiles`)
Articles liés TecDoc P∪M = 164+0(M) · stock=175 · **Compatible=1, probable=5, incertaine=3, masqué=166**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatible | OX 339/2D | Filtre à huile KNECHT OX 339/2D | n° d'article lié |  |
| Compatibilité probable — à vérifier | Filtre à huile FOE339/2D  | SKU-1781035188908-1003 | 73 OE communes (max 61 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile Shafer FOE339/2DH  | SKU-1781035188908-2026 | 71 OE communes (max 61 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile FEBI BILSTEIN 172618 | 172618 | 21 OE communes (max 21 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile Shafer FOM216  | SKU-1781035188908-2700 | 2 OE communes (max 2 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile KNECHT OC 534 | OC534 | 2 OE communes (max 2 sur 1 article) |  |
| Compatibilité incertaine | Filtre à huile FEBI BILSTEIN 172627 | 172627 | 1 OE communes (max 1 sur 1 article) |  |
| Compatibilité incertaine | Filtre à huile Shafer FOE205/2D | SKU-1781035188908-152 | 1 OE communes (max 1 sur 1 article) |  |
| Compatibilité incertaine | Filtre à huile Shafer FOM1252  | SKU-1781035188908-1493 | 1 OE communes (max 1 sur 1 article) |  |

## BV776KW — Citroën DS5 — Filtres (`filtres-carburant`)
Articles liés TecDoc P∪M = 163+1(M) · stock=160 · **Compatible=0, probable=4, incertaine=0, masqué=156**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatibilité probable — à vérifier | Filtre à carburant  Shafer FE208D  | SKU-1781035188908-1682 | 15 OE communes (max 15 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à carburant FEBI BILSTEIN 26336 | 26336 | 11 OE communes (max 11 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à carburant FEBI BILSTEIN 179000 | 179000 | 4 OE communes (max 4 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à carburant KNECHT KL 176/6D | KL1766D | 3 OE communes (max 3 sur 1 article) |  |

## BV776KW — Citroën DS5 — Compresseur clim (`compresseur-de-climatisation`)
Articles liés TecDoc P∪M = 356+6(M) · stock=20 · **Compatible=0, probable=19, incertaine=0, masqué=1**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatibilité probable — à vérifier | Compresseur de climatisation NISSENS 89063 | 890632 | 73 OE communes (max 41 sur 1 article) |  |
| Compatibilité probable — à vérifier | 10-80002-SX STELLOX air conditioner compre | 1080002SX | 67 OE communes (max 49 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32214 | 32214 | 55 OE communes (max 53 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32936 | 32936 | 51 OE communes (max 30 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32263 | 32263 | 39 OE communes (max 39 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32966 | 32966 | 27 OE communes (max 27 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32682 | 326821 | 21 OE communes (max 21 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF KLIMA 328 | 32816 | 14 OE communes (max 11 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32148 | 32148 | 11 OE communes (max 11 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32427 | 32427 | 11 OE communes (max 11 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32104 | 32104 | 7 OE communes (max 7 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NISSENS 89071 | 890717 | 4 OE communes (max 4 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation AVA RTAK628 | RTAK628 | 3 OE communes (max 3 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 320058 | 320058 | 3 OE communes (max 3 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NISSENS NIS 8 | 890919 | 3 OE communes (max 3 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NISSENS NIS 8 | 890044 | 2 OE communes (max 2 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NISSENS NIS 8 | 89574 | 2 OE communes (max 2 sur 1 article) |  |
| Compatibilité probable — à vérifier | NRF 32921 Compresseur de clim | 32921 | 2 OE communes (max 2 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF KLIMA NRF | 32860 | 2 OE communes (max 2 sur 1 article) |  |

## EM561AQ — Porsche Cayenne 92A — Filtres (`filtres-air`)
Articles liés TecDoc P∪M = 181+0(M) · stock=351 · **Compatible=1, probable=7, incertaine=1, masqué=342**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatible | Filtre à air MANN-FILTER C 39 219 | C39219 | n° d'article lié |  |
| Compatibilité probable — à vérifier | Filtre à аir Shafer SX792M  | SKU-1781035188908-2943 | 11 OE communes (max 10 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à аir Shafer SX792MNB | SKU-1781035188908-2944 | 11 OE communes (max 10 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à аir Shafer SX792NB | SKU-1781035188908-458 | 11 OE communes (max 10 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à аir Shafer SX792  | SKU-1781035188908-2678 | 11 OE communes (max 10 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à air KNECHT LX 792 | LX 792 | 10 OE communes (max 9 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à air FEBI 32138 | 32138 | 3 OE communes (max 3 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à Air Shafer SX1826  | SKU-1781035188908-1898 | 3 OE communes (max 3 sur 1 article) |  |
| Compatibilité incertaine | Filtre à Air Shafer SX1826NB  | SKU-1781035188908-2812 | 1 OE communes (max 1 sur 1 article) |  |

## EM561AQ — Porsche Cayenne 92A — Filtres (`filtres-huiles`)
Articles liés TecDoc P∪M = 183+0(M) · stock=175 · **Compatible=3, probable=2, incertaine=1, masqué=169**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatible | Filtre à huile MANN-FILTER HU 8001 x | HU8001X | n° d'article lié |  |
| Compatible | Filtre à huile KNECHT OX 196/3D | OX1963D | n° d'article lié |  |
| Compatible | Filtre à huile KNECHT OX 420D | OX420D | n° d'article lié |  |
| Compatibilité probable — à vérifier | Filtre à huile Shafer FOE196/3D  | SKU-1781035188908-888 | 9 OE communes (max 4 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile Shafer FOE196/1D  | SKU-1781035188908-2413 | 4 OE communes (max 3 sur 1 article) |  |
| Compatibilité incertaine | Filtre à huile Shafer FOE379D | SKU-1781035188908-2328 | 1 OE communes (max 1 sur 1 article) |  |

## EM561AQ — Porsche Cayenne 92A — Filtres (`filtres-carburant`)
Articles liés TecDoc P∪M = 96+0(M) · stock=160 · **Compatible=1, probable=1, incertaine=0, masqué=158**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatible | Filtre à carburant FEBI BILSTEIN 101319 | 101319 | n° d'article lié |  |
| Compatibilité probable — à vérifier | Filtre à carburant Shafer FE341 | SKU-1781035188908-541 | 5 OE communes (max 4 sur 1 article) |  |

## EM561AQ — Porsche Cayenne 92A — Compresseur clim (`compresseur-de-climatisation`)
Articles liés TecDoc P∪M = 193+2(M) · stock=20 · **Compatible=0, probable=15, incertaine=0, masqué=5**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatibilité probable — à vérifier | 10-80002-SX STELLOX air conditioner compre | 1080002SX | 69 OE communes (max 50 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32214 | 32214 | 53 OE communes (max 49 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NISSENS 89063 | 890632 | 46 OE communes (max 41 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32263 | 32263 | 37 OE communes (max 37 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32936 | 32936 | 31 OE communes (max 30 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32148 | 32148 | 11 OE communes (max 11 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32104 | 32104 | 7 OE communes (max 7 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NISSENS 89071 | 890717 | 4 OE communes (max 4 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation AVA RTAK628 | RTAK628 | 3 OE communes (max 3 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 320058 | 320058 | 3 OE communes (max 3 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NISSENS NIS 8 | 890919 | 3 OE communes (max 3 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NISSENS NIS 8 | 890044 | 2 OE communes (max 2 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NISSENS NIS 8 | 89574 | 2 OE communes (max 2 sur 1 article) |  |
| Compatibilité probable — à vérifier | NRF 32921 Compresseur de clim | 32921 | 2 OE communes (max 2 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF KLIMA NRF | 32860 | 2 OE communes (max 2 sur 1 article) |  |

## EA063ZY — Renault Mégane IV — Filtres (`filtres-air`)
Articles liés TecDoc P∪M = 110+24(M) · stock=351 · **Compatible=3, probable=7, incertaine=2, masqué=339**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatible | Filtre à air FEBI BILSTEIN 101666 | 101666 | n° d'article lié |  |
| Compatible | Filtre à air FEBI BILSTEIN 40209 | 40209 | n° d'article lié |  |
| Compatible | Filtre à air FEBI BILSTEIN 107277 | 107277 | n° d'article lié |  |
| Compatibilité probable — à vérifier | Filtre à Air Shafer SX3014  | SKU-1781035188908-768 | 12 OE communes (max 11 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à Air Shafer SX2631NB | SKU-1781035188908-1894 | 11 OE communes (max 11 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à Air Shafer SX2631  | SKU-1781035188908-2301 | 11 OE communes (max 11 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à Air Shafer SX2631M  | SKU-1781035188908-2489 | 11 OE communes (max 11 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à Air Shafer SX2631MNB  | SKU-1781035188908-2992 | 11 OE communes (max 11 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à air FEBI BILSTEIN 179908 | 179908 | 4 OE communes (max 4 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à air FEBI BILSTEIN 109084 | 109084 | 3 OE communes (max 3 sur 1 article) |  |
| Compatibilité incertaine | Filtre à air BLUE PRINT ADN12287 | ADN12287 | 1 OE communes (max 1 sur 1 article) |  |
| Compatibilité incertaine | Filtre à Air Shafer SX4138  | SKU-1781035188908-1002 | 1 OE communes (max 1 sur 1 article) |  |

## EA063ZY — Renault Mégane IV — Filtres (`filtres-huiles`)
Articles liés TecDoc P∪M = 137+9(M) · stock=175 · **Compatible=2, probable=9, incertaine=3, masqué=161**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatible | Filtre à huile FEBI BILSTEIN 109603 | 109603 | n° d'article lié |  |
| Compatible | OC 978 | Filtre à huile KNECHT OC 978 | n° d'article lié |  |
| Compatibilité probable — à vérifier | Filtre à huile Shafer FOM100  | SKU-1781035188908-490 | 122 OE communes (max 122 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile Shafer  FOM100S  | SKU-1781035188908-1253 | 122 OE communes (max 122 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile Shafer FOM467 | SKU-1781035188908-1523 | 117 OE communes (max 113 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile FEBI BILSTEIN 32223 | 32223 | 52 OE communes (max 52 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile KNECHT OC 727 | OC727 | 32 OE communes (max 32 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile BOSCH F 026 407 396 | f026407396 | 24 OE communes (max 24 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile BOSCH F 026 407 176 | 026407176 | 9 OE communes (max 9 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile FOM195 - Shafer | SKU-1781035188908-2135 | 6 OE communes (max 4 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile Shafer FOM196  | SKU-1781035188908-1417 | 2 OE communes (max 1 sur 1 article) |  |
| Compatibilité incertaine | Filtre à huile FEBI BILSTEIN 33772 | 33772 | 1 OE communes (max 1 sur 1 article) |  |
| Compatibilité incertaine | Filtre à huile MANN-FILTER W 67/1 | W671 | 1 OE communes (max 1 sur 1 article) |  |
| Compatibilité incertaine | Filtre à huile Shafer FOM570 | SKU-1781035188908-138 | 1 OE communes (max 1 sur 1 article) |  |

## EA063ZY — Renault Mégane IV — Filtres (`filtres-carburant`)
Articles liés TecDoc P∪M = 77+32(M) · stock=160 · **Compatible=3, probable=5, incertaine=0, masqué=152**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatible | Filtre à carburant FEBI 101654 | 101654 | n° d'article lié |  |
| Compatible | Filtre à carburant BLUE PRINT ADR162314 | ADR162314 | n° d'article lié |  |
| Compatible | Filtre à carburant BOSCH F 026 402 247 | F026402247 | n° d'article lié |  |
| Compatibilité probable — à vérifier | Filtre à carburant Shafer FE338/26D  | SKU-1781035188908-1404 | 36 OE communes (max 25 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à carburant Shafer FM485/5D  | SKU-1781035188908-2647 | 15 OE communes (max 13 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à carburant PURFLUX FCS921 | FCS921 | 11 OE communes (max 5 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à carburant BOSCH F 026 402 165 | F026402165 | 6 OE communes (max 4 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à carburant DELPHI HDF887 | HDF887 | 2 OE communes (max 2 sur 1 article) |  |

## DG503JB — Ford Transit V363 — Filtres (`filtres-air`)
Articles liés TecDoc P∪M = 166+0(M) · stock=351 · **Compatible=1, probable=6, incertaine=2, masqué=342**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatible | Filtre à air FEBI BILSTEIN 49645 | 49645 | n° d'article lié |  |
| Compatibilité probable — à vérifier | Filtre à air FEBI BILSTEIN 31151 | 31151 | 17 OE communes (max 15 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à Air Shafer SX2065/1  | SKU-1781035188908-2053 | 9 OE communes (max 7 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à air Shafer SX4403M  | SKU-1781035188908-2019 | 4 OE communes (max 4 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à air FEBI BILSTEIN 103803 | 103803 | 4 OE communes (max 4 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à air Shafer SX4403  | SKU-1781035188908-1581 | 4 OE communes (max 4 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à аir Shafer SX978  | SKU-1781035188908-50 | 2 OE communes (max 2 sur 1 article) |  |
| Compatibilité incertaine | Filtre à air FEBI BILSTEIN 31434 | 31434 | 1 OE communes (max 1 sur 1 article) |  |
| Compatibilité incertaine | Filtre à аir Shafer SX51020  | SKU-1781035188908-2552 | 1 OE communes (max 1 sur 1 article) |  |

## DG503JB — Ford Transit V363 — Filtres (`filtres-huiles`)
Articles liés TecDoc P∪M = 138+13(M) · stock=175 · **Compatible=0, probable=7, incertaine=0, masqué=168**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatibilité probable — à vérifier | Filtre à huile FOE339/2D  | SKU-1781035188908-1003 | 65 OE communes (max 61 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile Shafer FOE339/2DH  | SKU-1781035188908-2026 | 63 OE communes (max 59 sur 1 article) |  |
| Compatibilité probable — à vérifier | OX 339/2D | Filtre à huile KNECHT OX 339/2D | 58 OE communes (max 56 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile Shafer FOM1252  | SKU-1781035188908-1493 | 12 OE communes (max 11 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile FEBI BILSTEIN 109018 | 109018 | 2 OE communes (max 2 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile MANN-FILTER W 7034 | W7034 | 2 OE communes (max 2 sur 1 article) |  |
| Compatibilité probable — à vérifier | Filtre à huile KNECHT OC 1414 | OC1414 | 2 OE communes (max 2 sur 1 article) |  |

## DG503JB — Ford Transit V363 — Filtres (`filtres-carburant`)
Articles liés TecDoc P∪M = 104+0(M) · stock=160 · **Compatible=1, probable=1, incertaine=0, masqué=158**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatible | Filtre à carburant MANN-FILTER PU 12 003/1 | PU120031Z | n° d'article lié |  |
| Compatibilité probable — à vérifier | Filtre à carburant Shafer FE387D  | SKU-1781035188908-2419 | 16 OE communes (max 14 sur 1 article) |  |

## DG503JB — Ford Transit V363 — Courroies/Galets (`courroie-de-distribution`)
Articles liés TecDoc P∪M = 27+1(M) · stock=16 · **Compatible=0, probable=0, incertaine=0, masqué=16**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|

## DG503JB — Ford Transit V363 — Courroies/Galets (`composants-et-courroie-accessoire`)
Articles liés TecDoc P∪M = 730+3(M) · stock=34 · **Compatible=0, probable=1, incertaine=2, masqué=31**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatibilité probable — à vérifier | Courroie trapézoïdale à nervures CONTINENT | 4PK922 | 8 OE communes (max 8 sur 1 article) |  |
| Compatibilité incertaine | Courroie trapézoïdale à nervures CONTINENT | 6PK2215 | 1 OE communes (max 1 sur 1 article) |  |
| Compatibilité incertaine | Kit de courroie d'accessoire INA 529 0361  | 529036110 | 1 OE communes (max 1 sur 1 article) |  |

## DG503JB — Ford Transit V363 — Compresseur clim (`compresseur-de-climatisation`)
Articles liés TecDoc P∪M = 373+1(M) · stock=20 · **Compatible=0, probable=4, incertaine=0, masqué=16**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32966 | 32966 | 27 OE communes (max 27 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32936 | 32936 | 18 OE communes (max 18 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NISSENS 89063 | 890632 | 17 OE communes (max 17 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF KLIMA 328 | 32816 | 3 OE communes (max 3 sur 1 article) |  |

## DS914AA — Opel Vivaro B — Courroies/Galets (`courroie-de-distribution`)
Articles liés TecDoc P∪M = 11+1(M) · stock=16 · **Compatible=0, probable=0, incertaine=1, masqué=15**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatibilité incertaine | Kit chaîne de distribution SKF VKML 86001 | VKML86001 | 1 OE communes (max 1 sur 1 article) |  |

## DS914AA — Opel Vivaro B — Courroies/Galets (`composants-et-courroie-accessoire`)
Articles liés TecDoc P∪M = 264+8(M) · stock=34 · **Compatible=1, probable=2, incertaine=0, masqué=31**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatible | Kit de courroie d'accessoire INA 529 0247  | 529024710 | n° d'article lié |  |
| Compatibilité probable — à vérifier | Kit de courroie d'accessoire INA 529 0355  | 529035510 | 30 OE communes (max 24 sur 1 article) |  |
| Compatibilité probable — à vérifier | Kit de courroie d'accessoire INA 529 0317  | 529031710 | 21 OE communes (max 17 sur 1 article) |  |

## DS914AA — Opel Vivaro B — Compresseur clim (`compresseur-de-climatisation`)
Articles liés TecDoc P∪M = 497+12(M) · stock=20 · **Compatible=1, probable=8, incertaine=0, masqué=11**

| Niveau | Pièce | Réf | Évidence | ✅/❌ Andrij |
|---|---|---|---|---|
| Compatible | Compresseur de climatisation NRF 32966 | 32966 | n° d'article lié |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NISSENS 89063 | 890632 | 39 OE communes (max 39 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32936 | 32936 | 30 OE communes (max 30 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32682 | 326821 | 21 OE communes (max 21 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF KLIMA 328 | 32816 | 20 OE communes (max 17 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32427 | 32427 | 11 OE communes (max 11 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32214 | 32214 | 8 OE communes (max 8 sur 1 article) |  |
| Compatibilité probable — à vérifier | Compresseur de climatisation NRF 32104 | 32104 | 7 OE communes (max 7 sur 1 article) |  |
| Compatibilité probable — à vérifier | 10-80002-SX STELLOX air conditioner compre | 1080002SX | 6 OE communes (max 4 sur 1 article) |  |


## Synthèse
- **Compatible (ferme, lié serveur) : 19** — 0 FP par construction (article réellement lié au véhicule).
- Compatibilité probable (OE≥2) : 103 · incertaine (OE=1) : 16 · masqué : 2786.
- Apport set 'M' (moteurs) : +113 articles liés qui manquaient au flux P-seul.
