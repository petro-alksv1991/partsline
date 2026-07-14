# Bilan système matching — état des lieux complet — 2026-07-15

**READ-ONLY.** Ce document **constate** l'architecture et les chiffres en production ; il ne recommande ni
n'applique rien. Sources : code (`lib/tecdoc.ts`, `lib/vis.ts`, `lib/category-match.ts`, `lib/matching/*`,
`app/api/category/products/route.ts`), index figé `lib/matching/sku-legacy-index.json`
(`resolutionVersion=5045fddf45f2`, built 2026-07-11), audit `docs/AUDIT_V3_VS_V4_2026-07-15.md`,
baseline `docs/V4_RELIABILITY_baseline_2026-07-13.md`, requêtes prod du jour (overrides 333/308/1).

---

## 1. Architecture effective en production

Le pipeline réel, étage par étage. Pour chacun : **ce qu'il attrape**, **ce qu'il ne peut structurellement PAS
attraper**, et le **mécanisme compensatoire**.

```
  Plaque FR ──[VIS REST]──▶ kType ──┐
                                     ├─[V4 pair-based P∪M]─▶ set compatible ─[overrides]─▶ [filtre stock]─▶ UI
  slug catégorie ─[category-match]─▶ nodeIds ─┘
```

### Étage 0 — Résolution véhicule : plaque → kType (`lib/vis.ts`)
- **Mécanisme** : `GET {VIS_BASE_URL}/api/v1/vrm/fr/{plaque}?lang=fr` (VIS REST de TecAlliance,
  `vis.ts:208`), lit `vehicleInformation.ktype`. **Cache Prisma `vehicleLookupCache` 30 j** (`search/results.ts:141`).
  VIN → `getVehiclesByVIN` (TecDoc DLB) uniquement pour saisie VIN (`vis.ts:254`).
- **Attrape** : plaque FR → 1 kType TecDoc, mis en cache.
- **Ne peut PAS attraper** : plaque absente de VIS ; véhicule **multi-kType** (générations/motorisations
  ambiguës — on prend le résultat VIS) ; marchés non-FR. **Ce n'est PAS `getVehiclesByVRM` de TecDoc** (service
  externe séparé, cf. Livrable 2 §3).
- **Compensatoire** : cache 30 j (absorbe l'indispo VIS), fallback VIN.

### Étage 1 — Résolution catégorie : slug → nodeIds (`lib/category-match.ts`)
- **Mécanisme** : `resolveNodeIds(kType, slug)` (`:553`) en couches : cache process → cache segment →
  `SLUG_NODEID_OVERRIDE_BY_SEGMENT` → **`SLUG_NODEID_OVERRIDE`** (carte gelée slug→nodeId) → `scoreFacetsToNodeIds`
  (scoring flou sur l'arbre réel du véhicule via `getAssemblyGroupFacets`). nodeIds → `assemblyGroupNodeIds` de
  `getArticles`.
- **Attrape** : 91 slugs catégorie → nœuds assembly-group du véhicule.
- **Ne peut PAS attraper** : la **divergence de nodeId par kType/segment** (un même slug pointe un nœud différent
  selon l'arbre du véhicule — 4 bugs Andrij historiques). Un slug sans nœud gelé valide.
- **Compensatoire** : `resolveNodeIdsDynamic` (`:590`, ignore les overrides, re-résout sur l'arbre live si les
  nœuds gelés rendent 0 article alors que le stock DB existe) + `SLUG_NODEID_OVERRIDE_BY_SEGMENT` + cache segment.

### Étage 2 — Moteur V4 pair-based (`lib/matching/engine.ts` + `apply.classifyStockV4`) — **ACTIF EN PROD**
- **Mécanisme** : chaque SKU porte ses `legacyArticleId` (résolus **offline**, index figé). `fetchLinkedLegacyIds`
  (`engine.ts:187`) appelle `getArticles(legacyArticleIds=chunk≤1000, linkageTargetId=kType, type P puis M,
  includeGenericArticles)`. SKU **compatible ssi un de ses legacyId est lié au véhicule** (P∪M). Branché
  `route.ts:180` (`classifyStockV4`).
- **Attrape** : le lien d'identité TecDoc réel → élimine les FP « référence OE partagée » (la marque est portée par
  l'ID, pas par un numéro partagé) ; **récupère 1 986 FN** que l'ancien moteur V3 (engine-strict) ratait.
- **Ne peut PAS attraper** (3 angles morts structurels) :
  1. **SKU sans identité** — 284 pièces mécaniques `noIdentityMechanical` → **fallback V3** (comportement V3
     inchangé, aucun diff/risque). Consommables/chimie (11 catégories) exclus du pair-based par nature.
  2. **Sur-déclarations LINKED** — un `legacyArticleId` **trop large** (typiquement Shafer, ~40 équivalents/réf,
     max 718) lie génuinement la pièce à des véhicules où elle est **physiquement incompatible**. En TecDoc c'est
     un vrai lien → **V4 la montre → invisible pour V4** (c'est un « gain » V4, pas un retrait). Ex. **SB24008**
     (plaquette L102·H50·É19) liée à 10 véhicules aux plaquettes LINKED de 137–172 mm.
  3. **Sous-déclarations TecDoc** — un legacyId réel **non lié** alors que la pièce conviendrait (FN). **Indissociable
     d'un FP sans oracle** (C.4 : le linkage n'est pas la vérité terrain).
- **Compensatoire** : canal `own_ref_tolerant` (390, SKU sans marque TecDoc) ; fallback V3 (284) ; pour l'angle (2)
  → **triage T2 dimensionnel offline** (`v4_triage.py`, `includeArticleCriteria`) + **denylist** (étage 3) ; pour
  l'angle (3) → arbitrage **Andrij** (backlog §3).

### Étage 3 — Overrides (`productKtypeOverride`, `route.ts:169-186`) — dernier filtre, indépendant du flag
- **Mécanisme** : table `(productId, kType, status[incompatible|compatible], note)`. `incompatible` → **retiré** ;
  `compatible` → **forcé visible**. Appliqué en dernier, après le moteur.
- **Attrape** : verrouille les **FP prouvés** (denylist **333** incompatible → cachés) ; **préserve la zone grise**
  (allowlist **308** compatible → maintenue visible, zéro FN de prudence) ; **FM834** (1, allowlist historique).
- **Ne peut PAS attraper** : uniquement ce qui a été **trié/vérifié** (offline ou Andrij) — pas de découverte
  automatique en ligne.
- **Compensatoire** : moteur de triage (`v4_triage.py` T1/T2/T4) + verdicts Andrij ; outillage date-partitionné
  (`v4_apply_denylist.ts` / `v4_rollback_denylist.ts`) réversible à 100 %.

### Étage 4 — Filtre stock (`route.ts:126`)
- **Mécanisme** : retire les produits **fantômes** (`quantityStock=0 ET quantityStore=0`).
- **Effet** : le **live est toujours ≤ au shadow** (le shadow porte sur le stock brut, fantômes inclus). Aucune
  logique matching — filtre métier de disponibilité.

---

## 2. Chiffres consolidés

### 2a. Couverture V4 (index figé `5045fddf45f2`, 5 100 SKU)
| Canal | SKU | Traitement |
|---|--:|---|
| Identité **primaire** `v4_pair` | **4 707** | pair-based (own branded + jumeaux PRIMARY, sans cap) |
| Identité **tolérante** `own_ref_tolerant` | **390** | exact brand-tolérant (SKU sans marque TecDoc) |
| **Total couvert** (meta) | **4 779** | pair-based actif |
| **Mécaniques sans identité** `v3_fallback` | **284** | comportement V3 conservé (0 diff) |
| Catégories **chimiques** exclues | **11 cats** | adblue, cire, fluides, lave-glace, liquide-de-frein… |
| Couverture pièces **à fitment** | **96,6 %** | (le reste = fallback/chimie) |

### 2b. Overrides prod (jour)
| Liste | Volume | Rôle |
|---|--:|---|
| **Denylist** (incompatible) | **333** | FP prouvés cachés — t2dur **325** + andrij **8** |
| **Allowlist statu-quo** (compatible) | **308** | zone grise maintenue visible (zéro FN) |
| **FM834** (compatible) | **1** | allowlist historique |

### 2c. Fiabilité par strate (matrice de l'audit, actualisée)
| Strate | Volume | Preuve | Confiance | Risque résiduel |
|---|---|---|---|---|
| **Validé humain** (Andrij + legacy) | 12 SKU (+49 legacy) | verdict « не підходить » | **Maximale** | nul |
| **FP prouvé T2-dur** | 325 occ / ~237 SKU | mismatch dimensionnel dur | **Haute** | ~0 (hors gabarit physique) |
| **FP prouvé cardinalité** | 108 occ / 71 SKU | surplus + OE faible | **Moyenne** | soft (alternative génuine possible) |
| **Statu-quo allowlist** | 308 occ / 211 SKU | aucune (prudence) | **Indéterminée** | maintenu visible → attend Andrij |
| **Backlog indécidé** | 192 SKU | — | — | à trancher (Andrij) |
| **GAINS V4** | 1 986 occ | linkage pair-based | **Haute** | pièces récupérées |

### 2d. Gains vs V3 (shadow 99 véh × 49 cat)
| | Pièces affichées |
|---|--:|
| V3 shadow | **7 280** |
| V4 shadow brut | **6 455** |
| Prod simulée (V4 + overrides) | **6 764** |
- V3→V4 : **−2 811 PERTES** / **+1 986 GAINS**. Retrait réel **client-facing ≈ 412 FP prouvés** (les 2 103
  non-vendables n'étaient jamais montrés en live).
- Baseline fiabilité : **61,4 %** des affichages V3 confirmés par linkage ; 38,6 % candidats FP ; ~31 % recall
  manqué (candidats FN).
- **Énoncé client** : « ~95 % des pièces affichées sont linkage-confirmées ; ~5 % (zone grise) en attente
  d'expertise ; aucun faux positif prouvé n'est affiché. »

---

## 3. Backlog priorisé

| # | Chantier | Dépendance | Effort | Note |
|---|---|---|---|---|
| 1 | **Verdicts Andrij 13-14** (12 pièces QA) | **Andrij** | Faible (attente réponse) | calibre la fiabilité ; sentinelles déjà en place |
| 2 | **Backlog 192 INDÉCIDABLE** (`ANDRIJ_INDECIDABLE_2026-07-15`) | **Andrij** | Moyen (revue terrain) | **46 % = filtres-air (26 %) + roulements (20 %)** → cf. Livrable 2 §3 |
| 3 | **14 courroies VAG** (composants-courroie) | **Andrij** | Faible | sous-ensemble du backlog, à confirmer |
| 4 | **Reference Info / `referenceTypeKey`** comme gate | **Patrik / TecAlliance** | — | **Écarté** : actif mais 1,8 % couverture + absent cross-marque → pas un levier (mesuré) |
| 5 | **`replacedBy` / `replaces` / `comparableNumbers`** (chaînes de remplacement) | **Interne** (probe) | Moyen | non exploité en prod — cf. Livrable 2 §1 (gain à estimer) |
| 6 | **Gate T2 runtime** (porter le triage dimensionnel offline en ligne) | **Interne** | Moyen/Élevé | rendrait la denylist auto — cf. Livrable 2 §3 quick win |
| 7 | **`includeArticleCriteria` en runtime** (criteria n) | **Interne** | Faible/Moyen | aujourd'hui **offline seulement** (`v4_triage`) — brique du gate T2 |
| 8 | **Dédup catalogue `SKU-178…`** | **Interne** | Faible/Moyen | pièces dupliquées au catalogue (hors scope denylist) |
| 9 | **Re-build mensuel de l'index** (refresh TecDoc) | **Interne** | Faible (planifier) | couverture ↑, fallback ↓ ; déclencheur = `dataVersion` — cf. Livrable 2 §4 |

**Angles morts qui n'ont PAS de solution interne** (dépendent d'un oracle) : les **sous-déclarations TecDoc**
(FN indissociables des FP sans Andrij) et la **largeur des fichiers Shafer** (source de sur-déclaration ;
atténuée par triage T2, non supprimable côté data).

---

## Synthèse
- **Le cœur (V4 pair-based) est fiable** : il matérialise le lien d'identité TecDoc réel, récupère 1 986 pièces,
  élimine les FP réf-partagée. Les erreurs résiduelles viennent de **3 sources partagées** (identité manquante,
  largeur Shafer, sous-déclaration TecDoc), pas du moteur.
- **Les angles morts structurels sont compensés** par des étages dédiés (triage T2 + denylist pour les
  sur-déclarations ; fallback V3 pour l'absence d'identité ; allowlist pour la prudence zone grise).
- **Le reste ouvert est majoritairement un besoin d'oracle** (Andrij) — pas de dette code bloquante. Les leviers
  d'optimisation TecDoc encore disponibles sont détaillés dans `docs/AUDIT_OPTIMISATION_TECDOC_2026-07-15.md`.
