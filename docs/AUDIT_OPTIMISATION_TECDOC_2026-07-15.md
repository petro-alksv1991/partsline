# Audit d'optimisation TecDoc — doc vs implémentation — 2026-07-15

**READ-ONLY.** Confronte la doc TecDoc Pegasus 3.0 (`docs/TecdocToCatDLB.pdf` 132 p, API reference JSON DLB ;
`docs/TecDoc Pegasus 3.0 API - Onboarding Guide 3.1 (2).pdf` 38 p) à notre implémentation réelle (`lib/tecdoc.ts`,
`lib/vis.ts`, `lib/category-match.ts`, `lib/matching/{engine,v4,apply,cache}.ts`, `app/api/*/route.ts`,
`scripts/v4_build_index.py`, `scripts/v4_triage.py`). **Aucune recommandation appliquée** — les GO ensuite.
Les deux PDF ont été lus intégralement (aucune page illisible).

> **⚠ Corrections de nommage relevées à la lecture** (à vérifier dans tout code futur) :
> `includeArticleLinkages` → le vrai nom getArticles est **`includeLinkages`** (et il **n'est valide que si on
> filtre par linkageTargetId**). `includePartsListComponents` → **`includePartsListArticles`**. **`includeUsageNumbers`
> n'existe PAS** sur `getArticles` (usage numbers = services `getAssignedArticlesByIds*`/`getDirectArticlesByIds*`).
> Et le couple id/type de cible est **`linkage…`** sur getArticles mais **`linking…`** sur les services `…ByIds`.

---

## 1. Matrice service × usage

Sur les **70 opérations** documentées dans `TecdocToCatDLB`, nous en utilisons **4 familles**. Reste ci-dessous
ce que nous ignorons et ce qu'il apporterait.

### 1a. Services UTILISÉS
| Service | Où | Params clés envoyés | Verdict |
|---|---|---|---|
| **`getArticles`** (pair-based V4) | `engine.ts:187` | `legacyArticleIds`(chunk≤1000), `linkageTargetId=kType`, type **`P` puis `M`**, `includeGenericArticles`, perPage 1000 | ✅ cœur — exploité correctement |
| **`getArticles`** (truth set V2/V3) | `engine.ts:108` | `linkageTargetId`, `P`/`M`, `includeOEMNumbers`+`includeGenericArticles`, `assemblyGroupNodeIds?`, pagination réelle (cap 5000) | ✅ |
| **`getArticles`** (UI direct) | `tecdoc.ts:322` | `linkageTargetId`, type `P` (défaut), `include*` selon `fields` (oem/generic/full+images), perPage 1000 | ✅ |
| **`getArticles`** (recherche OE) | `tecdoc.ts:800` | **`searchType:1`**, `includeOEMNumbers`, `linkageTargetId?`, `assemblyGroupNodeIds?` | ✅ fallback |
| **`getArticles`** (sonde linkage) | `tecdoc.ts:839` | **`searchType:0` exact**, `searchQuery=ref`, `linkageTargetId`, perPage 5 | ✅ gate live « réf vraiment liée ? » |
| **`getArticles`** (facettes catégorie) | `tecdoc.ts:446` | **`perPage:0`**, `assemblyGroupFacetOptions{enabled, assemblyGroupType P/B, includeCompleteTree}` | ✅ arbre catégorie |
| **`getArticles`** (criteria) | `v4_triage.py:115` | `linkageTargetId`, `P`/`M`, **`includeArticleCriteria`**, `includeGenericArticles`, `includeOEMNumbers`, perPage 200 | ⚠ **offline seulement** (cf. §3) |
| **`getArticles`** (builder) | `v4_build_index.py:99/132` | `searchType:0` exact, `dataSupplierIds:[did]` (puis sans, tolérant), `includeGenericArticles` | ✅ résolution identité |
| **`getLinkageTargets`** | `engine.ts:97`, `tecdoc.ts:396/516/602/639/685` | `linkageTargetIds:{type:'P',id:kType}` (engines) ; `type:'S'` (model series) ; `includeMfrFacets`/`includeAllFacets` ; lit **`subLinkageTargetType`** | ✅ engine ids + drill-down |
| **`getVehiclesByVIN`** | `tecdoc.ts:754` | `vin`, `linkageTargetCountry fr` | ✅ saisie VIN |
| **`getPegasusVersionInfo2`** | `engine.ts:84` | — | ⚠ **DÉPRÉCIÉ** → `getVersion` (cf. §4) |

### 1b. Services / paramètres IGNORÉS (documentés, à valeur potentielle)
| Documenté | Ce qu'il donnerait | Utilité pour nous |
|---|---|---|
| **`includeLinkages`** + **`linkageCriteria[]`** | par linkage : critères de **restriction** (moteur/châssis/boîte, `isMandatory`, `isInterval`) | **FORT** — désambiguïser les variantes liées au MÊME kType (cf. §3) |
| **`includeReplacedByArticles`** / **`includeReplacesArticles`** (searchType 4/5) | chaînes de **supersession** (numéros remplacés/remplaçants) | **MOYEN** — récupérer des FN de re-référencement (cf. §5 quick win 2) |
| **`criteriaFilters[]`** `{criteriaId,rawValue}` | filtrage **dimensionnel côté serveur** | Moyen — on le fait client/offline aujourd'hui |
| **`genericArticleIds[]`** (param API) | filtrage genericId **côté serveur** | Faible — on filtre `buildGenericFilter` **client** (`engine.ts:254`) |
| **`includeComparableNumbers`** (searchType 3) | comparables cross-marque | **Faible** — mesuré : sans `referenceTypeKey` cross-marque → non fiable |
| **`includeCriteriaFacets`** / **`…Sorting`** / **`applyDqmRules`** | facettes de critères + valeurs DQM permises (⚠ requiert `linkageTargetId` + **1 seul** `genericArticleId`) | Moyen — narrowing par catégorie |
| **`articleStatusIds[]`** (Key Table 73) | filtrer les articles **hors production/statut** | Faible/Moyen — hygiène catalogue |
| **`getArticleDirectSearchAllNumbersWithState`** | recherche numéro + **état** de l'article | Faible |
| **`getArticleLinkedAllLinkingTarget4` / `…ByIds3`** | véhicules liés à un article (`linked` bool) | **Inexploitable** — `articleLinkages` **vide sur notre accès** (cf. §5, à confirmer Patrik) |
| **`getOEArticlesByVIN`** / VIN services | OE + IAM par VIN | licence additionnelle (onboarding) — à confirmer |
| `sort[]` (score/linkageSortNum) | tri par pertinence TecDoc | cosmétique |

> **Non applicable** : **`getVehiclesByVRM` n'existe pas** dans Pegasus DLB — la doc renvoie à un **service VRM
> externe séparé** (« new Vehicle Identification Service »). Nous utilisons **déjà** ce service via **VIS REST**
> (`lib/vis.ts:208`, `/api/v1/vrm/fr/{plaque}`). Le mapping plaque→kType est donc **correct et hors DLB** — rien à
> « rapatrier » côté getArticles. Les anciens `getVehiclesByKeyNumberPlates*` du DLB sont eux-mêmes **dépréciés**.

---

## 2. Par type de véhicule (`linkageTargetType`)

**Doc** : `P` = Vehicle Type = **Passenger + Motorcycle + LCV combinés** ; `V` = VP seul ; `L` = LCV seul ;
`B` = moto ; `O`/`C`/`T` = utilitaires lourds/tracteurs ; `M` = moteur ; `A` = essieu ; `K`/`H`/`S` = carrosserie
CV / HMD / série. La vraie sous-classe est dans **`subLinkageTargetType`** (P est un parapluie).

**Nous** : `P` partout pour le set de vérité, **∪ `M`** (moteur, via engine ids) → l'ensemble P∪M. `S` pour les
séries (drill-down). On **lit** `subLinkageTargetType` (`inferLinkageTargetType`, `tecdoc.ts:396`).

**Verdict** :
- **`P` est le choix OPTIMAL, pas un raccourci.** Comme `P` **inclut déjà LCV et moto**, un kType d'utilitaire
  léger est **couvert nativement**. **`kt119852` (Doblo Cargo = LCV)** est **correctement traité en `P`** — ses
  linkages LCV sont dans `P`. Basculer en `V` serait une **régression** (perte des linkages LCV/moto). Rien à
  changer.
- **AIXAM (set QA)** : la doc **ne connaît ni AIXAM, ni quadricycle, ni micro-voiture** (0 occurrence dans les 2
  PDF). Deux cas : (a) l'AIXAM a un kType TecDoc → `P` le couvre (rien à faire) ; (b) l'AIXAM **n'est pas dans
  TecDoc** → **aucun chemin documenté**, c'est un trou de référentiel côté TecAlliance (à signaler Patrik, pas un
  bug code). Le mapping plaque→kType (VIS) est le point de vérité — si VIS ne rend pas de kType, le matching n'a
  pas d'ancre.
- **Levier `M` bien exploité** : le P∪M ajoute les articles liés au **moteur** — indispensable pour les catégories
  moteur (courroies, pompes). Conforme au flux documenté.

---

## 3. Par catégorie de pièce (mécanismes de resserrement)

**Doc** — pour resserrer par catégorie/variante : `assemblyGroupNodeIds`, `genericArticleIds`, `criteriaFilters`,
et surtout **`includeLinkages` → `linkageCriteria[]`** (restrictions moteur/châssis/boîte modélisées en
`CriteriaRecord` : `isMandatory`, `isInterval`, `rawValue`).

**Nous** : `assemblyGroupNodeIds` (résolu par `category-match.ts`, scoring flou) ✅ ; `genericArticleId` filtré
**client** (`buildGenericFilter`, SENSIBLE_V2) ; **`includeArticleCriteria` uniquement offline** (triage T2 →
denylist). **Nous n'envoyons AUCUN `linkageCriteria` / `criteriaFilters` / restriction de linkage.**

**Croisement avec les catégories RED du backlog** (192 INDÉCIDABLE) :
| Catégorie | % backlog | Pourquoi indécidable | Levier documenté non exploité |
|---|--:|---|---|
| **filtres-air** | **26 %** | plusieurs filtres liés au même kType (variantes moteur/panneau vs cylindrique) ; T2 dimensionnel offline ne tranche pas | **`linkageCriteria`** (critère mandatory distinguant la variante) + `includeArticleCriteria` runtime |
| **roulement-de-roue** | **20 %** | avant/arrière, avec/sans capteur ABS partagent le kType | **`linkageCriteria`** (position d'essieu / capteur) |
| plaquettes-de-frein | 10 % | essieu AV/AR, sur-déclaration Shafer | T2 dimensionnel (déjà offline) + `linkageCriteria` essieu |
| bras/rotules/courroies | ~24 % cumul | multi-fit plateforme | `linkageCriteria` + genericId serveur |

→ **filtres-air + roulements = 46 % du backlog**, et leur indécidabilité vient **précisément** de ce que nous
n'exploitons pas les **critères de linkage** (qui portent la restriction distinguant deux pièces liées au même
véhicule). C'est le **gisement d'optimisation le plus net** — mais à **prouver par POC offline** avant tout
runtime (comme l'a été le triage), car la couverture réelle de `linkageCriteria` sur notre accès n'est pas mesurée.

**Attributs spécifiques** (freins L×H×É, filtres type/Ø, roulements alésage/Ø) : disponibles via
`includeArticleCriteria`, **déjà exploités offline** (T2). Les porter en runtime = le « gate T2 runtime » (quick
win 3). Les facettes de critères (`includeCriteriaFacets`, `applyDqmRules`) exigent **1 seul genericArticleId** —
donc utilisables par catégorie ciblée, pas en balayage.

---

## 4. Quotas, perfs, versions

- **Quotas / rate-limit / fair-use** : **AUCUN documenté** (confirmé sur les 132+38 pages). Seuls plafonds : auth
  dynamique (IP 1 h, clé 24 h). Auth = **ProviderId + clé statique** (`X-Api-Key`) **ou** whitelist IPv4. Nous
  utilisons `X-Api-Key` ✅. Pas de contrainte de débit à respecter côté doc → notre parallélisme builder (~12 662
  appels) n'enfreint aucune limite écrite (mais prudence : absence de doc ≠ absence de limite serveur).
- **Pagination** : `getArticles` perPage défaut 10, **cap ~10 000 résultats paginables**, `maxAllowedPage` rendu,
  **augmenter perPage réduit maxAllowedPage**. Nous : perPage **1000** + pagination réelle via `maxAllowedPage`
  (cap 5000) ✅. `getOEArticlesByVIN` perPage **max 100** (si un jour utilisé). `perPage:0` = facettes seules ✅
  (déjà exploité pour l'arbre).
- **Versions** : le service **courant** est **`getVersion`** (`supplierDataVersion`, `referenceDataVersion`,
  `buildDate`, `buildVersion`, « à utiliser tel quel »). Nous utilisons **`getPegasusVersionInfo2` (DÉPRÉCIÉ)**
  pour `dataVersion` dans la clé de cache (`engine.ts:84`). **Ça marche** (invalidation naturelle sur bump), mais
  c'est une **méthode dépréciée** → quick win 1. L'onboarding **ne documente aucune cadence** de mise à jour ni
  déclencheur de rebuild → notre « re-build mensuel » n'a pas de contrat doc : le seul signal fiable est le
  **changement de `supplierDataVersion`**.
- **Cache** (non documenté par TecDoc, bien implémenté chez nous) : LinkedSet 30 j **clé versionnée**
  `${kType}|${nodeIds}|${dataVersion}` ✅ ; V4 par kType clé `s4-${dataVersion}-${resolutionVersion}` ✅ ; VIS 30 j ;
  linkage-proof 24 j. **⚠ Caches NON versionnés** (durée de vie process) : `vehicleDetailsCache`,
  `assemblyGroupCache`, `kTypeLinkageCache` (`tecdoc.ts:167`), `nodeIdCache`/`segmentNodeIdCache`
  (`category-match.ts:462`) → ne se rafraîchissent **qu'au redémarrage**, pas sur bump de version (risque faible
  de servir un arbre/détail périmé après une mise à jour TecDoc).

---

## 5. Verdict final

### ✅ Exploité correctement
Moteur pair-based `legacyArticleIds` (le bon paradigme) ; set de vérité **P∪M** ; `includeGenericArticles`/
`includeOEMNumbers` ; `assemblyGroupNodeIds` ; `getLinkageTargets` pour engine ids + `subLinkageTargetType` ;
**`P` = choix optimal** (couvre LCV/moto, Doblo inclus) ; plaque→kType via **VIS** (le bon service, pas un DLB
déprécié) ; **dataVersion dans les clés de cache** ; pagination `maxAllowedPage` ; `includeArticleCriteria`
offline pour le triage T2.

### ⚠ Sous-exploité (gain estimé)
1. **`includeLinkages` + `linkageCriteria`** — désambiguïser les variantes liées au même kType. **Gain : réduire
   l'indécidabilité du backlog RED (46 %)**. Effort **Moyen** (POC offline d'abord ; couverture à mesurer).
2. **`includeReplacedByArticles`/`includeReplacesArticles`** dans le builder — récupérer des FN de supersession.
   **Gain : recall**. Effort **Faible/Moyen** (offline, zéro risque runtime).
3. **`includeArticleCriteria` en runtime** (gate T2) — auto-attraper les sur-déclarations type SB24008 sans
   denylist manuelle. **Gain : systématiser**. Effort **Moyen** (logique critères en hot path).
4. **`criteriaFilters[]` / `genericArticleIds[]` côté serveur** — alléger vs filtrage client. Effort Faible, gain
   perf marginal.
5. **`articleStatusIds`** — écarter les articles hors statut. Effort Faible, hygiène.

### ⛔ Inexploitable sur notre accès (à confirmer au dossier Patrik)
- **`articleLinkages` / `getArticleLinkedAll*`** — **vides sur notre accès** (T3 abandonné, `v4_triage.py:4`). À
  confirmer avec Patrik (droit d'accès ou licence).
- **`referenceTypeKey`** cross-marque — actif mais **1,8 % de couverture** + **absent sur `comparableNumbers`
  cross-marque** (mesuré, `v4_refinfo_diag2.py`) → **pas un gate**.
- **`getVehiclesByVRM`** — n'existe pas dans le DLB (service VRM externe, = notre VIS). Rien à exploiter.
- **VIN services `getOEArticlesByVIN` / `getPartsByVINExt`** — **licence additionnelle** (onboarding §5) — à
  confirmer avec Patrik si utile.

### 🏆 Top 3 quick wins
| # | Action | Effort | Gain |
|---|---|---|---|
| **1** | Migrer `getPegasusVersionInfo2` (déprécié) → **`getVersion`** + gater le re-build mensuel sur le changement de `supplierDataVersion` | **Faible** | Robustesse (méthode supportée) + déclencheur de rebuild fiable |
| **2** | Ajouter **`includeReplacedByArticles`/`includeReplacesArticles`** au builder offline → étendre l'identité pair-based aux chaînes de supersession | **Faible/Moyen** | Recall (FN de re-référencement récupérés) |
| **3** | **POC offline `includeLinkages`+`linkageCriteria`** ciblé filtres-air/roulements → mesurer si les restrictions de linkage désambiguïsent le backlog RED | **Moyen** | Réduire l'indécidabilité de **46 %** du backlog sans oracle |

> Les 3 quick wins sont **offline / à faible risque** (aucun ne touche le hot path runtime avant validation POC),
> cohérents avec la méthode éprouvée du projet (prouver en shadow/offline avant tout runtime). **Aucun GO pris ici.**
