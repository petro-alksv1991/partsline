# Correctif structurel anti-faux-positifs — flag de risque produit + vérification linkage ciblée

> 2026-06-30 · DB prod · TecDoc provider 25902. Élimine la cause racine des faux positifs
> « multi-fit », au lieu d'accumuler des `ProductKtypeOverride` par couple produit × véhicule.

## Problème

Les 47 faux positifs corrigés (batch 1 : 29, batch 2 : 18) l'ont été via
`ProductKtypeOverride status='incompatible'` — **un patch par couple (produit, kType)**. Ces
mêmes produits restent potentiellement faux positifs sur **tous les véhicules non testés**
partageant la même référence OE. Il fallait corriger **à la source**.

**Cause racine** (déjà documentée dans `lib/oem-match.ts`). Un produit est affiché parce que
son `crossCode` partage **1-2 réfs OE** avec un article *multi-fit* présent dans le node TecDoc
de la catégorie, alors que **son propre n° d'article n'est PAS lié à ce véhicule** dans TecDoc.
La réf OE partagée, elle, est bien liée au véhicule — mais via *d'autres* articles. Le matching
par référence OE seule ne distingue pas les deux cas.

**Discriminant fiable** (méthode étalon du repo, `scripts/diag-prob12.ts` /
`full-qa-validation.ts`) : `searchType=0` (recherche par n° d'article exact) filtré par kType.
- `> 0` → l'article est **réellement lié** au véhicule → compatible (même rangé sous un autre node).
- `= 0` → **non lié** → le match ne venait que de la réf OE partagée → **faux positif**.

---

## Phase 1 — Identification des produits à risque (indépendamment du véhicule)

Script : `scripts/identify-fp-risk-products.ts`. Réutilise la logique de confirmation FP de
`full-qa-validation.ts` (≥3 réfs → réfuté, même type pièce → réfuté, linkage `searchType=0` →
réfuté). L'univers de candidats = les **47 couples avérés** de la QA exhaustive batch 1+2
(`docs/full-qa-report*.md`), qui a déjà balayé **33 kTypes × 91 catégories** avec cette
méthodo. On NE réinvente pas le balayage (instable + coûteux) : on en **reprend les résultats
confirmés** et on calcule le ratio de linkage par produit.

**Ratio (indépendant d'un véhicule précis)** :
```
ratio = (#kTypes du panel où le n° d'article EST réellement lié, searchType=0)
        / (#kTypes du panel où le produit matche via réf OE partagée seulement)
```
Un ratio proche de 0 = produit qui ne matche JAMAIS par son propre article là où il apparaît →
faux positif systémique partout, pas seulement sur les 33 kTypes testés.

**Critère de flag** : `existsGlobal > 0` (article connu de TecDoc → la preuve de linkage au
runtime est exploitable) **ET** ratio < 1 (≥1 occurrence non liée). Les SKU internes absents de
TecDoc (`existsGlobal = 0`, ex. `SKU-1781035188908-…`) ne sont **pas** flaggés : leur linkage
n'est pas prouvable → on éviterait des faux négatifs (ce sont d'ailleurs les cas « non tranchés »
de la QA, jamais confirmés comme FP).

### 19 produits flaggés (ratio = 0 sur le panel — `ProductRiskFlag`)

| productId | SKU (n° article) | Titre | Catégorie | #occ. panel | linkés | ratio | existsGlobal |
|---|---|---|---|---|---|---|---|
| 45 | 1417203SX | STELLOX steering rack boot | composants-de-direction | 9 | 0 | 0.00 | 1 |
| 73 | 5702339SX | STELLOX front control arm | bras-de-suspension | 4 | 0 | 0.00 | 1 |
| 76 | 5702342SX | STELLOX front control arm | bras-de-suspension | 4 | 0 | 0.00 | 1 |
| 4717 | 19397 | Biellette barre stab. FEBI | barre-stabilisatrice | 4 | 0 | 0.00 | 8 |
| 5017 | 422010710 | Culbuteur INA 422 0107 10 | culbuteur | 4 | 0 | 0.00 | 1 |
| 3774001 / 4913 | 3774001 | Silent bloc barre stab. LEMFÖRDER | barre-stabilisatrice | 3 | 0 | 0.00 | 2 |
| 4827 | 818048110 | Biellette barre stab. FAG | barre-stabilisatrice | 3 | 0 | 0.00 | 7 |
| 4845 | 38822 | Biellette barre stab. FEBI | barre-stabilisatrice | 3 | 0 | 0.00 | 7 |
| 42 | 57-00237A-SX | STELLOX front upper control arm | bras-de-suspension | 2 | 0 | 0.00 | 1 |
| 60 | 5210085SX | STELLOX ball joint | joints-rotule | 2 | 0 | 0.00 | 1 |
| 278 | 5703639SX | STELLOX front lower control arm | bras-de-suspension | 1 | 0 | 0.00 | 1 |
| 82 | 5500388SX | STELLOX steering rod | composants-de-direction | 1 | 0 | 0.00 | 1 |
| 4911 | 2580101 | Biellette barre stab. LEMFÖRDER | barre-stabilisatrice | 1 | 0 | 0.00 | 1 |
| 5025 | 4324901 | Biellette barre stab. LEMFÖRDER | barre-stabilisatrice | 1 | 0 | 0.00 | 1 |
| 425 | 1582082SX | STELLOX drive (cardan) | cardan | 1 | 0 | 0.00 | 1 |
| 75 | 5700197SX | STELLOX front lower control arm | bras-de-suspension | 1 | 0 | 0.00 | 1 |
| 4942 | 3505701 | Biellette barre stab. LEMFÖRDER | barre-stabilisatrice | 1 | 0 | 0.00 | 1 |
| 4846 | 2304030 | Biellette barre stab. SASIC | barre-stabilisatrice | 1 | 0 | 0.00 | 1 |
| 4957 | 900081 | Soufflet amortisseur SACHS | kit-de-protection-amortisseur | 1 | 0 | 0.00 | 7 |

**Lecture** : les 19 produits ont `ratio = 0` (jamais liés là où ils matchent) et un article
connu de TecDoc (`existsGlobal ≥ 1`) → faux positifs systémiques avérés. 7 catégories concernées,
toutes des pièces mécaniques suspension/direction/freinage. Aucun autre produit du catalogue
n'est avéré FP : la QA exhaustive (2314 combinaisons) n'a relevé que ces 19 (les autres suspects
ont été réfutés : ≥3 réfs, même type de pièce, ou article lié au véhicule).

> **Note d'exécution.** Au moment du calcul, l'API TecDoc renvoyait des réponses vides/timeouts
> (rate-limiting après le balayage intensif). Le `existsGlobal` ci-dessus provient donc des
> **rapports QA autoritaires** (colonne « article TecDoc=N », capturée API saine, batch 1 ET
> batch 2 **post-activation marques**). Le `linkage = 0` des 47 occurrences est lui aussi
> confirmé deux fois (batch 1 + non-régression batch 2 post-activation). **Re-vérifié en direct
> en Phase 3 après purge du rate-limit : les 47 occurrences confirment `linkage = 0` live** → le
> flag des 19 est validé sur données fraîches (cf. Phase 3 §A).

---

## Phase 2 — Mécanisme : flag DB + vérification linkage ciblée au runtime

### a) Table `ProductRiskFlag` (réversible, traçable)
Migration `prisma/migrations/20260630120000_add_product_risk_flag/` (appliquée en prod).
```
ProductRiskFlag { id, productId @unique, ratio Float, reason String, createdAt, updatedAt }
```
Un flag par produit à risque (≠ un override par couple produit × kType). `ratio` + `reason`
documentent la décision. **Réversible** : supprimer la ligne désactive le gate pour ce produit.
On a préféré une table dédiée à une colonne `Product` (traçabilité ratio/raison/date, sans
toucher la table chaude `Product`).

### b) Helper TecDoc réutilisable
`lib/tecdoc.ts → countArticleVehicleLinkage(articleNumber, kType?, linkageTargetType='P')` :
`searchType=0` exact. `>0` lié, `0` non lié, `-1` erreur réseau (jamais interprété comme « non lié »).

### c+d) Gate « preuve de linkage » dans `app/api/category/products/route.ts`
Après le scoring et les overrides, **avant** l'assemblage de la liste :

1. On charge `ProductRiskFlag` pour les seuls produits candidats de cette requête
   (`score=1`, non `incompatible`/`compatible`). **0 produit flaggé → coût nul** (99% des catégories).
2. Pour chaque produit flaggé affiché via **réf OE seule** (`score=1`, **≤2 réfs**, jamais via son
   propre n° d'article), on appelle `countArticleVehicleLinkage(art, kType)` **en direct** :
   - `linkage = 0` → **masqué** (faux positif structurel) ;
   - `linkage > 0` → **affiché** (réellement compatible sur ce véhicule) ;
   - `linkage = -1` (erreur réseau) → **on n'agit pas** (jamais de faux négatif sur incident TecDoc).
3. Appels en parallèle (`Promise.all`), 1 appel par produit flaggé candidat.

**Auto-correctif** : pour TOUT véhicule (testé ou non), le gate revérifie le linkage en direct →
plus besoin d'ajouter un `ProductKtypeOverride` manuel à chaque signalement.

**Sûreté faux négatif** : le gate ne touche QUE les 19 produits flaggés (polluants avérés). Un
produit légitime n'est jamais flaggé → jamais gated. Un produit flaggé réellement lié à un
véhicule reste affiché (linkage > 0). Même pendant un incident/rate-limit TecDoc, le gate ne
peut affecter que ces 19 produits — jamais le catalogue légitime.

---

## Phase 3 — Validation (le correctif ne casse rien) — **OK ✓**

Script : `scripts/validate-structural-fp-fix.ts`, exécuté en prod après purge du rate-limit
TecDoc (récupération confirmée — l'article témoin `183929` répond à nouveau). **Les appels live
confirment l'évidence QA** : les 47 occurrences ont bien `linkage = 0` en direct (post-récupération)
→ les flags ne reposaient pas sur des données throttlées.

- **A — 47 couples avérés, gate SANS overrides** : pour chaque (produit, kType),
  `flaggé ∈ ProductRiskFlag` ET `countArticleVehicleLinkage(art, kType) = 0` (live) → le gate les
  masque. **Résultat : 47/47 masqués ✓** (les 47 faux positifs connus restent bloqués même si on
  retirait les `ProductKtypeOverride`).
- **B — absence de faux négatif** :
  - B1 : set flaggé = exactement les 19 avérés, **0 extra ✓**.
  - B2 : témoin légitime INA `530069931` (réfuté par la QA car lié VW) — **absent du stock actif
    actuel** (contrôle ignoré, pas en rayon). La garantie tient par construction : le gate
    n'itère que sur les 19 produits flaggés → aucun produit légitime non flaggé n'est jamais touché.
- **C — kTypes NON testés** (hors panel : 21487, 100942, 13720, 35103, 102643, 9099) — simulation
  route complète (gate, sans overrides) sur les 7 catégories FP-prone : **29 combos routés**, le
  gate a **bloqué 1 faux positif sans test explicite** (`1417203SX` STELLOX rack boot sur
  kType **100942** / composants-de-direction, flaggé + non lié → masqué) et **0 produit flaggé
  réellement lié n'a été masqué à tort**. → Preuve que le correctif agit **à la racine** sur des
  véhicules jamais testés. (Peu d'occurrences car ces kTypes aléatoires partagent peu de réfs OE
  avec les polluants, surtout VW/MB/PSA ; l'essentiel est qu'aucune n'échappe au gate.)
- **D — perf** : latence d'un appel `countArticleVehicleLinkage` (searchType=0) :
  **moy 315 ms · p50 318 ms · p90 408 ms** (n=47, retry inclus). **Impact requête catégorie : 0 ms**
  si aucun produit flaggé (≈99 % des catégories) ; sinon ~315 ms × (#produits flaggés matchés),
  exécutés **en parallèle** (`Promise.all`) → +1 aller-retour TecDoc au pire, uniquement sur les
  7 catégories mécaniques contenant un des 19 produits.

`tsc --noEmit` : **0 erreur**. `npm run build` : **exit 0**. `scripts/test-nodeids-regression.ts` :
**TOUS VERTS (11/11)** — dont le nouveau cas `tambour-de-frein`, aucune régression.

---

## Recommandation finale — overrides manuels redondants ?

**Garder les `ProductKtypeOverride 'incompatible'` existants en complément**, au moins pour
l'instant :
- Le gate structurel **dépend de TecDoc au runtime** ; les overrides sont une couche statique
  qui masque les 47 couples connus **même si l'API TecDoc est indisponible** (résilience).
- Les overrides ne coûtent rien (lookup DB déjà fait) et n'introduisent pas de faux négatif.
- Le gate **généralise** la correction aux véhicules non couverts par les overrides — c'est sa
  valeur ; il ne rend pas les overrides nuisibles, juste non strictement nécessaires sur les 47
  couples déjà patchés.

→ **Ne pas supprimer** les overrides maintenant. Réévaluer après quelques semaines de gate en
prod (logs `LINKAGE_PROOF_GATE`) : si le gate masque de façon fiable les 47 couples, les overrides
deviennent purement une sécurité « offline » et pourront être retirés lot par lot si souhaité.
