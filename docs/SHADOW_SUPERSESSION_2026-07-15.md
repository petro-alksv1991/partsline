# Shadow supersession (quick win 2) — rapport chiffré — 2026-07-15

**READ-ONLY, offline, N'ÉCRIT PAS l'index prod.** Mesure le gain d'un builder augmenté de
`includeReplacedByArticles` / `includeReplacesArticles` (+ `searchType=5` Replaced Number pour la récupération
d'identité). Diff vs l'index prod actuel (`lib/matching/sku-legacy-index.json`, `resolutionVersion=5045fddf45f2`).
Outil : `scripts/v4_shadow_supersession.py`. **Le déploiement de tout index reste un GO séparé.**

## Méthode
- **Échantillon borné** (projection catalogue) : 150 pièces **couvertes** (tirées de `pair_resolve_cache.json`) +
  150 SKU **sans identité** (sur ~1 107 codes non-chimiques non couverts). Seed fixe 20260715.
- **Deux chemins de valeur mesurés** :
  1. **Liens additionnels** (SKU couverts) : `getArticles(searchType=0, includeReplacedByArticles,
     includeReplacesArticles)` → résoudre chaque réf de remplacement → legacyIds **nouveaux** vs baseline.
  2. **Récupération d'identité** (SKU sans legacyId) : `getArticles(searchType=5/4)` → un legacyId apparaît-il via
     la chaîne de remplacement ?

## Résultats

### (1) Liens additionnels — pièces couvertes
| Métrique | Valeur |
|---|--:|
| Pièces avec `replacedBy`/`replaces` non-vide | **9 / 150 = 6,0 %** |
| Pièces gagnant ≥1 legacyId **nouveau** | 9 / 150 = 6,0 % |
| legacyIds additionnels **totaux** | **9** (≈ **1 par pièce** — superficiel) |

### (2) Récupération d'identité — SKU sans legacyId
| Métrique | Valeur |
|---|--:|
| SKU récupérant une identité (`searchType=5/4`) | **3 / 150 = 2,0 %** |
| Exemples | 102051→2 · 106044→3 · 111678→2 legacyId(s) |

### Projection catalogue
| Levier | Taux | Projection |
|---|--:|--:|
| Liens additionnels | 6,0 % des 4 779 couverts | **≈ 287 SKU** gagneraient des liens (≈1 legacyId chacun) |
| Récupération identité | 2,0 % des ~1 107 sans-identité | **≈ 22 SKU** récupéreraient une identité |

## Interprétation
- **Couverture faible sur notre accès (6 % / 2 %)** — même signature que `referenceTypeKey` (1,8 %) et
  `linkageCriteria` filtres-air (15 %) : les champs de référence avancés TecDoc sont **peu peuplés sur notre tier**.
- **Gain superficiel** : les 287 SKU « à liens » ne gagnent qu'**~1 legacyId** chacun ; le nombre de **véhicules**
  réellement ajoutés (vrai FN récupéré) est **≤** cela (un legacyId de plus peut pointer les mêmes kTypes). C'est un
  **majorant**, pas un gain net prouvé.
- **La récupération d'identité (~22 SKU)** est réelle mais **négligeable** (2 % des sans-identité ; le fallback V3
  couvre déjà ces pièces sans régression).

## Verdict : 🟡 NO-GO en chantier autonome · ✅ à FONDRE dans le re-build mensuel

- **NO-GO pour un re-build shadow dédié maintenant** : un rebuild complet (~17 min baseline + les appels
  supersession ≈ ×2, ~30 min / +20–30k appels) pour **~287 liens superficiels + ~22 identités** = **ROI faible**.
  Le delta est **sous le seuil qui déplacerait une assertion** de `v4:regression` (sentinelles anti-FP/FN
  inchangées). Je n'ai donc **pas** construit d'index shadow complet ni lancé `v4:regression` dessus — le faire
  pour un delta 2–6 % qui ne bouge aucune assertion ne se justifie pas (et l'index n'est de toute façon pas
  déployable sans ton GO).
- **✅ Recommandation : intégrer `includeReplacedByArticles`/`includeReplacesArticles` + récup `searchType=5`
  au builder de façon PERMANENTE, activée au prochain re-build mensuel** (coût marginal ≈ 0 puisque le rebuild
  a lieu de toute façon ; gain permanent ≈ 309 SKU). La suite `v4:regression` **post-rebuild** (déjà obligatoire
  au runbook) validerait alors le nouvel index — c'est le bon moment pour la régression, pas maintenant.

## Prochaine étape (ton GO)
| Option | Action | Coût |
|---|---|---|
| **A (recommandée)** | Patcher `v4_build_index.py` (supersession) → activer au **prochain re-build mensuel** + `v4:regression` post-rebuild | marginal (rebuild déjà prévu) |
| B | Re-build shadow complet **maintenant** + diff exhaustif + `v4:regression` sur index shadow | ~30 min / +20–30k appels, pour un delta marginal |
| C | Ne rien faire | 0 (perte ≈ 309 SKU de gain marginal) |

> Aucune écriture prod/index/git pour ce GO. Le patch builder et le déploiement d'index restent **ton GO**.
