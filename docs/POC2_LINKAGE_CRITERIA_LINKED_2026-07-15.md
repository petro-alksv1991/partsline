# POC-2 — `linkageCriteria` sur le set LINKED (roulements) — verdict criteria-gate — 2026-07-15

**READ-ONLY, offline, zéro écriture.** Suite du POC-1 (`docs/POC_LINKAGE_CRITERIA_2026-07-15.md`) qui donnait un
« GO conditionnel » pour la refonte du levier vers la **sur-déclaration du set LIÉ** (roulements). Ce POC-2 le teste
concrètement : sur les roulements que **V4 montre (linked)** dans le panel, les `linkageCriteria` **mandatory**
(côté d'assemblage, code moteur…) permettent-ils de détecter automatiquement une sur-déclaration en les confrontant
aux **critères article** de la pièce (« pièce arrière liée à un linkage essieu avant ») ? Outil : mesure ad-hoc
(reverse map legacyId→SKU, `includeAll`). Panel : 18 kTypes roulement (sur 99), 191 roulements liés.

## Résultats
| Métrique | Valeur |
|---|--:|
| Roulements liés (panel, 18 kTypes) | **191** |
| `Côté d'assemblage` **mandatory** présent sur le linkage | **152 / 191 = 80 %** (confirme POC-1) |
| Côté **comparable** (présent à la fois sur linkage **ET** critère article, même pièce) | **0 / 191** |
| **Contradictions détectables** (article revendique un côté absent du linkage) | **0** |
| Notre **stock** roulement | 780 SKU · **30 couverts** (≥1 legacyId) |
| Roulements liés au panel qui sont **NÔTRES** (client-facing) | **0** |

## Interprétation — pourquoi 0 contradiction (structurel, pas d'échantillonnage)
- **TecDoc énonce le côté UNE seule fois** : soit comme **attribut de l'article** (ex. « 3RG 15200 » →
  articleCriteria `Côté d'assemblage = Essieu avant droit/gauche », linkage vide), soit comme **restriction de
  linkage** (ex. « A.B.S. 200404 » → linkage `Côté = Essieu avant`, articleCriteria = dimensions seules). **Jamais
  les deux sur la même pièce.** ⇒ il n'y a **rien à croiser** : la confrontation article-vs-linkage est vide par
  construction.
- Le côté du linkage est une **VÉRITÉ** (où la pièce se monte), **pas un signal d'erreur**. Sur un véhicule,
  l'essieu avant ET l'essieu arrière existent → un roulement « avant » et un roulement « arrière » sont **tous deux
  génuinement compatibles**. Il n'y a **pas de sur-déclaration à détecter** via le côté : c'est un critère de
  **position**, pas de compatibilité.
- La **vraie** sur-déclaration d'un roulement (pièce physiquement fausse) se détecte par **dimensions** (Ø int/ext,
  largeur) → c'est le test **T2 déjà en place**, pas les linkageCriteria.
- **Surface client-facing ≈ nulle** : notre stock roulement est à peine couvert (30/780 ont une identité legacyId),
  et **aucun** de nos roulements couverts n'apparaît dans le set lié du panel. Un gate côté n'aurait rien à filtrer.

## Verdict : ⛔ NO-GO — criteria-gate « côté » comme détecteur de sur-déclaration
Le POC-1 laissait espérer un levier fort sur les roulements (81 % de côté mandatory). **Après inspection : NO-GO.**
1. **Contradiction structurellement impossible** : le côté n'est jamais présent des deux côtés (article + linkage)
   → **0 détection possible**, pas un problème d'échantillon.
2. **Le côté est une vérité de position, pas une erreur** : avant/arrière sont tous deux compatibles → rien à
   exclure. La sur-déclaration réelle = dimensionnelle = **déjà couverte par T2**.
3. **Surface nulle** : 0 de nos roulements couverts dans le set lié du panel → aucun bénéfice client.

> **Ce POC-2 clôt le levier `linkageCriteria`.** Le « GO conditionnel » de POC-1 se résout en **NO-GO** : les
> `linkageCriteria` sont soit **absents** (backlog non-lié, POC-1), soit **non exploitables comme signal d'erreur**
> (set lié, POC-2). Le seul usage résiduel serait un **label de position (AV/AR) en UI** — fonctionnalité produit,
> **hors scope précision matching**. **Aucun composant criteria-gate à construire.**

## Récapitulatif des 3 leviers d'optimisation TecDoc audités (2026-07-15)
| Levier | Couverture accès | Verdict |
|---|---|---|
| `getVersion` (quick win 1) | 100 % | ✅ **FAIT** (commit `cefca1c`) |
| `includeReplacedByArticles/Replaces` (quick win 2) | 6 % / 2 % | 🟡 à fondre au re-build mensuel (marginal) |
| `linkageCriteria` (quick win 3) | 38 % (mais inexploitable) | ⛔ **NO-GO** (POC-1 backlog non-lié + POC-2 pas de signal d'erreur) |

**Conclusion générale** : le moteur V4 pair-based + T2 dimensionnel + overrides couvrent l'essentiel ; les champs
de référence avancés TecDoc (referenceTypeKey, linkageCriteria, supersession) sont **trop peu peuplés ou non
actionnables sur notre accès** pour un gain de précision. **Le chantier bascule en maintenance.**
