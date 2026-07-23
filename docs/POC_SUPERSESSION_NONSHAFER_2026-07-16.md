# POC-SUPERSESSION (non-Shafer) — élargir l'identité pair-based aux chaînes de remplacement — 2026-07-16

**READ-ONLY, aucun override, aucun changement builder/prod.** Outil : `scripts/v4_poc_supersession.py`. Quick win 2
de `docs/AUDIT_OPTIMISATION_TECDOC_2026-07-15.md`.

## Question
Sur les **305 paires grises non-Shafer à marque source** (117 réfs), combien basculent en COMPATIBLE si l'identité
`legacyArticleId` inclut les numéros **remplaçants/remplacés** (`includeReplacedByArticles`/`includeReplacesArticles`)
— i.e. un numéro de la chaîne est **LINKED** au kType gris alors que l'identité actuelle ne l'est pas ?

## Méthode
Par réf : fetch chaîne (searchType 0 + did) → résout chaque numéro de chaîne en `legacyArticleId` → check linkage
**P∪M** par kType (batch, réplique exacte de `fetchLinkedLegacyIds` runtime). Garde sem==MATCH + cross-check
sentinelle. **Contrôle positif validé** : la méthode de linkage retrouve bien 5/5 legacyArticleId linkés à kt31536
(pas de faux négatif).

## Résultat chiffré — 424 appels
| Mesure | Valeur |
|---|--:|
| Réfs non-Shafer à marque source | 117 |
| **Réfs ayant une chaîne de supersession non vide** | **6 (5 %)** |
| Numéros de chaîne résolus | 7 |
| Paires (identité actuelle déjà linked = pas gris) | 0 (confirme : toutes grises) |
| **Bascules via chaîne (chain linked & own non linked)** | **0** |
| dont avec garde sem==MATCH | 0 |
| Cross-check sentinelle (FP récupérés par la chaîne) | **0 (propre)** |

Les 6 réfs à chaîne : `19397` (→44720/30164), `2471001` (→2470901), `530057810` (→530061110),
`559 1808 41` (→559015431), `KDP465030` (→KDP465040), `VKMA38339` (→VKMA38335). **Aucun** de ces numéros de
remplacement n'est linké à leur(s) kType(s) gris.

## Verdict — levier ÉCARTÉ (0 récupération)
**Supersession ne récupère AUCUNE paire grise non-Shafer.** Deux raisons **structurelles** :
1. **95 % des réfs grises n'ont pas de chaîne** — ce sont des pièces courantes, pas re-référencées.
2. **La supersession préserve l'ensemble d'applicabilité véhicule** : elle change le **numéro** d'article, pas les
   **linkages**. Si l'original n'est pas linké au véhicule, le remplaçant (même application, version plus récente) ne
   l'est pas non plus. Elle ne récupère un linkage que dans le cas rare où TecDoc aurait migré le linkage vers le
   nouveau numéro **sans** le porter sur l'ancien — ce qui n'arrive pour **aucune** des 6.

**⇒ Pas d'intégration builder** (le gate « bascules réelles » n'est pas atteint). Aucun changement `v4_build_index.py`.
Cross-check sentinelle propre (0 risque, contrairement au FE33826D).

## Méta-conclusion (motif partagé avec le POC referenceTypeKey)
`referenceTypeKey` (interchangeabilité) et `supersession` (re-référencement) échouent **pour la même raison de fond** :
ils décrivent l'**identité de la pièce**, pas le **fitment pièce↔véhicule**. Le gris non-Shafer résiduel est dominé
par des **pièces mécaniques multi-plateformes** (bras 68, courroie 78, cardan 33, direction 25, culbuteur 22…) dont
l'ambiguïté est une question de **fitment**, pas d'identité. Seuls deux leviers la tranchent : (a) **linkage TecDoc
direct** (déjà exploité), (b) **oracle Andrij**. Tout levier basé sur l'identité/référence de la pièce est
structurellement voué au 0-bascule ici. Cf. [[project_referencetypekey_cloture]] (même statut doctrinal).
