# Pistes structurelles 1-2-3 — matching TecDoc natif sans override

> 2026-07-01 · DB prod · TecDoc 25902. Une piste à la fois, validation complète entre chaque
> (jamais deux changements non validés simultanés). Référence de validation : les **47
> occurrences** de faux positifs (docs/full-qa-report*.md) + les **19 ProductRiskFlag**
> (docs/structural-fp-fix.md). Scripts : `piste1-probe.ts`, `piste1-measure.ts`.

---

## PISTE 1 — Filtre `referenceTypeKey` natif → **HYPOTHÈSE REJETÉE**

**Hypothèse** : les réfs OE qui causent les faux positifs multi-fit ne seraient pas des OE
« francs » mais des références de kit/comparables, distinguables via `referenceTypeKey`.

### ÉTAPE 1.1 — Le champ existe-t-il ?
`oemNumbers[]` de `getArticles` **n'expose PAS** `referenceTypeKey` avec `includeOEMNumbers:true`
seul (`fields:'oem'`, le chemin du scoring). Il apparaît **uniquement avec `includeAll:true`** :
`oemNumbers[i] = { articleNumber, mfrId, mfrName, matchesSearchQuery, referenceTypeKey, referenceTypeDescription }`.
→ Typage ajouté (`referenceTypeKey?`, `referenceTypeDescription?`) à `RawOemNumber`,
`TecDocArticle.oemNumbers` et `mapRawArticles` (lib/tecdoc.ts), **sans changement de comportement**
(champ inerte, non requis par `fields:'oem'`).

### ÉTAPE 1.2 — Mesure sur les 47 cas (`piste1-measure.ts`)
Pour chaque occurrence : `getArticles searchType=1` (OE) filtré par kType + node de la catégorie,
`includeAll` → `referenceTypeKey` de l'entrée `oemNumbers == réf FP` dans les articles sources.

| referenceTypeKey | Description TecDoc | # occurrences /47 |
|---|---|---|
| **1** | Échangeable (OE franc) | **8** |
| 3 | Pas directement interchangeable (pièce d'un kit) | 1 |
| 6 | Livraison contient plus de pièces que le kit | 1 |
| 7 | Livraison contient moins de pièces que le kit | 1 |
| 8 | La référence correspond à une composante | 1 |
| **absent** | (aucun `referenceTypeKey` sur l'entrée) | **35** |

### ÉTAPE 1.3 — Décision (chiffrée)
Règle du brief : *rejeter si la majorité ont `referenceTypeKey = 1` OU absent*.
→ **`=1` (8) + absent (35) = 43/47 (91,5 %)**. Seules **4/47** portent un type kit/composant
(3,6,7,8) qu'un filtre pourrait bloquer — et ces 4 sont **déjà couvertes** par les ProductRiskFlag.

**HYPOTHÈSE REJETÉE.** Un filtre `referenceTypeKey` :
- ne bloquerait pas 43/47 des faux positifs connus (réf OE franche ou sans type) ;
- exigerait `includeAll` (payload ~8×) sur les fetches 1000 articles → coût/latence + risque timeout ;
- pour un gain marginal (4 cas déjà gérés).

→ **Filtre NON implémenté** (ÉTAPE 1.4 sautée). Seul l'ajout de typage inerte (1.1) est conservé,
pour documenter le champ et permettre une reprise future si les données évoluent.

### ÉTAPE 1.5 — Non-régression
Aucun changement de comportement (typage inerte) → aucune régression possible.
`tsc --noEmit` : 0 erreur. `test-nodeids-regression` : **TOUS VERTS (11/11)**.
ProductRiskFlag rendus redondants par cette piste : **0** (filtre non implémenté).

---

## PISTE 2 — Filtre `articleStatusId` → **HYPOTHÈSE REJETÉE**

**Hypothèse** : les articles multi-fit qui polluent l'oemSet seraient obsolètes/remplacés
(statut ≠ Normal), portant des cross-refs OE périmées → filtrer par statut éliminerait les FP.

### ÉTAPE 2.1 — Le champ existe-t-il ?
`articleStatusId` (+ `articleStatusDescription`) est dans **`misc`** de l'article, présent
**seulement avec `includeAll`** (absent de `fields:'oem'`). Typage inerte ajouté à `RawArticle.misc`,
`TecDocArticle` (`articleStatusId?`, `articleStatusDescription?`) et `mapRawArticles` — **sans
changement de comportement**. Libellés **Key Table 73** (`getKeyValues`) : 0 En préparation,
**1 Normal**, 2 non-livrable, 5 Livrable uniquement à partir de la liste de pièces, 6 Illustration
avec texte, 7 Article factice, 9 N'est plus livrable par le fabricant…

### ÉTAPE 2.2 — Mesure sur les 47 cas (`piste2-measure.ts`)
Statut des **articles sources** (ceux dont `oemNumbers` contient la réf FP) par occurrence :

| Statut représentatif | # occurrences /47 |
|---|---|
| **1 = Normal** | **45** |
| 5 = Livrable à partir de liste de pièces | 1 (#60×119852 — mais 27 sources Normal en //) |
| 9 = N'est plus livrable par le fabricant | 1 (#42×59067 — mais 12 sources Normal en //) |

### ÉTAPE 2.3 — Décision (chiffrée)
**45/47 (96 %)** des articles sources sont **Normal (1)**. Les 2 cas non-Normal ont **aussi** des
articles sources Normal portant la même réf FP (12× / 27× Normal) → même en excluant les articles
obsolètes, la réf entrerait quand même dans l'oemSet via les articles Normal → **0 faux positif bloqué**.

**AUCUNE corrélation. HYPOTHÈSE REJETÉE.** Filtre `articleStatusId` **NON implémenté** (2.3/2.4
sans changement). Seul le typage inerte (2.1) est conservé.

### ÉTAPE 2.4 — Non-régression
Aucun changement de comportement → aucune régression. `tsc` 0 · `test-nodeids-regression` TOUS VERTS.
ProductRiskFlag rendus redondants par Piste 1+2 : **0**.

---

## PISTE 3 — Tri CDS/PDS en tie-breaker → _(à venir)_

---

## PISTE 3 — Tri CDS/PDS en tie-breaker → _(à venir)_
