# POC — `linkageCriteria` (quick win 3 de l'audit d'optimisation) — 2026-07-15

**READ-ONLY, offline, zéro écriture.** Teste le levier `includeLinkages` → `linkageCriteria` (restrictions de
linkage : essieu / moteur / châssis / année…) contre le backlog INDÉCIDABLE des catégories RED. Objectif : verdict
**GO / NO-GO** pour l'industrialisation. Source : `docs/AUDIT_OPTIMISATION_TECDOC_2026-07-15.md` §3, backlog
`docs/ANDRIJ_INDECIDABLE_2026-07-15` + `audit_logs/triage/phase4.jsonl`. Outil : `scripts/v4_poc_linkage_criteria.py`.

## Méthode
- **Échantillon** : 120 paires `(sku, kType)` INDÉCIDABLE (62 filtres-air + 58 roulements), **89 SKU uniques**,
  **23 kTypes** distincts.
- **Appel** : `getArticles(legacyArticleIds=<ids du SKU>, linkageTargetId=kType, linkageTargetType='P',
  includeLinkages / includeAll)` — `includeLinkages` filtré par `linkageTargetId` **comme la doc l'exige**.
- **Mesures** : (a) couverture réelle des `linkageCriteria` non-vides sur notre accès ; (b) les criteria
  distinguent-ils les variantes (essieu / moteur / capteur) ? (c) combien des 89 SKU seraient tranchés automatiquement ?

---

## Finding A — les pièces du backlog ne sont PAS liées (⇒ le levier ne peut PAS les toucher)

Le backlog INDÉCIDABLE est un sous-ensemble des **740 PERTES** (V3 montrait, **V4 cache**). Or **V4 cache
précisément parce qu'aucun `legacyArticleId` de la pièce n'est lié au véhicule**. Vérifié empiriquement :

| Test | Résultat |
|---|---|
| Paires backlog liées à leur kType (`legacyArticleIds` + `linkageTargetId`) | **0 / 12** (matching=0 partout) |
| Cause | INDÉCIDABLE ⊂ PERTES = **V4-caché = non-lié** (par construction du triage) |

> **`linkageCriteria` n'existe QUE sur un linkage.** Une pièce sans linkage au véhicule n'a pas de criteria à
> interroger. **Le levier est donc structurellement inapplicable au backlog INDÉCIDABLE.**
> **⇒ Réponse (c) : 0 des 89 SKU du backlog seraient tranchés par `linkageCriteria`.**

---

## Finding B — sur le SET RÉELLEMENT LIÉ, le levier existe et il est distinctif (mais c'est un AUTRE problème)

Là où le levier s'applique — les pièces **génuinement liées** (les GAINS V4 / la sur-déclaration multi-fit, type
SB24008) — la couverture est réelle et les criteria sont de vraies restrictions.

### Couverture globale (12 kTypes, toutes catégories)
| Métrique | Valeur |
|---|--:|
| Linkages mesurés | 3 044 |
| Avec `linkageCriteria` non-vide | 1 167 |
| **Couverture** | **38,3 %** (vs 1,8 % pour referenceTypeKey → **bien plus exploitable**) |

### (b) Les criteria SONT distinctifs — top types rencontrés
`Côté d'assemblage` (essieu AV/AR, 1510) · `pour numéro PR` (184) · **`Code moteur` (169)** · `Année jusqu'à/à
partir de` (122) · `Équipement véhicule` (62) · `pour Ø disque de frein` (51) · **`Châssis` (43)** · `Type
d'entraînement` (37) · `direction gauche/droite` (30) · `Type de boîte de vitesses`. Schéma complet :
`criteriaId, criteriaDescription, criteriaType, keyTableType/Num, rawValue, formattedValue, isMandatory, isInterval`.

### Couverture PAR CATÉGORIE RED (set lié, 14 kTypes) — **très contrastée**
| Catégorie | Linkages | Avec criteria | Couverture | dont **mandatory** | Types dominants |
|---|--:|--:|--:|--:|---|
| **roulements** | 129 | 104 | **80,6 %** | **143** | **Côté d'assemblage** (153), Nb pièces, Type véhicule, Type d'entraînement |
| **filtres-air** | 67 | 10 | **14,9 %** | **0** | Code moteur (4), zones climatisées, Année (non-mandatory) |

> - **Roulements** : levier **FORT** — 81 % de couverture, **restrictions obligatoires** (`isMandatory`), dominées
>   par **`Côté d'assemblage`** (essieu AV/AR) → capable de **désambiguïser la position** sur le set lié.
> - **Filtres-air** : levier **FAIBLE** — 15 % de couverture, **0 mandatory** (criteria informatifs : `Code moteur`,
>   `zones climatisées`, `Année`), non-décisifs.

---

## Verdict

### ⛔ NO-GO — résoudre le backlog INDÉCIDABLE avec `linkageCriteria`
Les 89 SKU du backlog sont des **PERTES non-liées** : elles n'ont **aucun linkage** au véhicule, donc **aucun
criteria** à interroger. **0 / 89 tranchable.** L'hypothèse du bilan (§3) — « l'indécidabilité RED = criteria non
exploités » — **est infirmée pour le backlog** : ces pièces ne sont pas « liées mais ambiguës », elles sont
**non-liées** (V3 les montrait par OE-partagé heuristique ; V4 a raison de les cacher). Leur sort dépend d'un
**oracle (Andrij)** ou d'une preuve dimensionnelle, **pas** de `linkageCriteria`.

### 🟡 GO CONDITIONNEL — refondre le levier vers la SUR-DÉCLARATION du set LIÉ (roulements d'abord)
Le vrai gisement de `linkageCriteria` est **l'autre problème** : les pièces que V4 **montre** (GAINS / multi-fit /
sur-déclaration type SB24008). Là :
- **Roulements** : 81 % de couverture + `Côté d'assemblage` obligatoire → un **gate `linkageCriteria` offline**
  pourrait retirer les roulements liés dont la position (essieu/entraînement) **contredit** la config du véhicule,
  ou distinguer AV/AR — **réduction de sur-déclaration mesurable**.
- **Filtres-air** : **pas** un candidat (15 %, non-mandatory).

**Ce n'est pas ce POC-ci** (échantillon = backlog non-lié) : il faut un POC-2 sur le **set LIÉ** (les GAINS
roulements + les cas type SB24008), qui mesure combien de sur-déclarations un gate `Côté d'assemblage` /
`Code moteur` / `Châssis` retirerait sans faux négatif.

### Top recommandations (aucune appliquée — GO ultérieur)
| Action | Cible | Effort | Gain attendu |
|---|---|---|---|
| **POC-2 gate `linkageCriteria`** | set LIÉ **roulements** (GAINS + multi-fit) | Moyen (offline, comme le triage) | réduire la sur-déclaration essieu/position |
| Écarter filtres-air du levier | — | — | 15 %/non-mandatory = pas de signal |
| Backlog INDÉCIDABLE | rester sur **oracle Andrij** + dimension | — | `linkageCriteria` n'aide pas (non-lié) |

> **Correction au bilan §3** : l'indécidabilité RED n'est **pas** « des pièces liées mal désambiguïsées » mais
> « des pièces **non liées** que V3 sur-montrait ». Le levier `linkageCriteria` vise la **sur-déclaration du set
> lié**, pas le backlog. Distinction structurante à retenir avant tout chantier.
