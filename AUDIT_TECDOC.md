# AUDIT TECDOC PEGASUS 3.0 — intégration Partsline

> **Statut : LECTURE SEULE.** Aucun fichier de production modifié. Seuls ajouts : `scripts/audit/`
> (harnais de tests empiriques + `test-vehicles.csv`). Toutes les affirmations sont sourcées `chemin:ligne`.
> Tests empiriques exécutés sur la **DB prod** + **TecDoc live** (provider 25902) le 2026-07-03.
> Preuves brutes : `scripts/audit/.audit-raw.json` (111 paires requête/réponse), `scripts/audit/part4-results.json`.

## Résumé exécutif (pour le consultant)

1. **L'usage de l'API TecDoc est globalement correct.** Chaque recherche d'articles envoie bien
   `linkageTargetId` (= kType) **+** `linkageTargetType` au serveur (`lib/tecdoc.ts:330-331`) : le
   filtrage véhicule côté serveur **existe**. L'hypothèse « filtrage serveur absent » est **infirmée**.
   Le type `'P'` (agrégat) est utilisé partout et **couvre les utilitaires** (prouvé Test C : Trafic III
   `P=346=L`, `V=∅`). Endpoints, auth, pagination, dimensionnement des caches : sains.

2. **La cause racine des faux positifs est le MODÈLE DE MATCHING côté client, pas l'appel serveur.**
   Un produit du stock est affiché dès qu'**une seule** de ses références croisées (`crossCode`) coïncide
   avec **une** référence OE de **n'importe quel** article du nœud véhicule (`buildOemSet` + `matchAndScoreOemSet`,
   `lib/oem-match.ts:107-192`). Comme une réf OE populaire (plaquette, courroie) est partagée par des
   dizaines de marques/véhicules, ce test produit des faux positifs **de même type de pièce**.

3. **Le « gate » anti-faux-positifs ne couvre qu'une minorité des cas ET n'est branché que sur UNE des
   deux chaînes.** Le gate (`app/api/category/products/route.ts:307-370`) ne masque que les FP **de type
   DIFFÉRENT** (garde-fou `sharePartType`), et **uniquement** dans `/api/category/products`. La page de
   résultats plaque/VIN réelle (`/api/search/results`) **n'a ni gate ni blocklist** (`route.ts:277`) et
   **tronque à 50 articles** (`perPage=50`, `route.ts:103`). Empiriquement (Test A), sur 4 catégories
   sensibles × 5 véhicules, **le gate aurait neutralisé 0 des faux positifs observés** (tous de même type).

4. **Verdict : CORRIGER l'existant** (l'infrastructure API est saine, les primitives du correctif
   existent déjà — `countArticleVehicleLinkage`), **mais en changeant la sémantique de matching** :
   passer de « partage une réf OE » à « le n° d'article du produit est réellement lié au kType ». Effort
   estimé **~1 semaine**. Détails et alternatives en Partie 5.

---

# PARTIE 1 — Cartographie

## 1.1 Architecture (arborescence commentée)

```
lib/
  tecdoc.ts            Client TecDoc Pegasus 3.0 (JSON/DLB). TOUS les appels catalogue.
                         getConfig (186), tecDocPost (209, fetch+timeout 8s, PAS de retry),
                         getArticlesByVehicle (294), getAssemblyGroupFacets (424),
                         inferLinkageTargetType (386), getVehicleDetails (505),
                         searchArticlesByOem (780, searchType=1), countArticleVehicleLinkage (830, searchType=0),
                         getVehiclesByVIN (748), getMakes/getModelSeries/getEngines (594/632/676).
  vis.ts               Client VIS (identification plaque/VIN). REST GET, PAS DLB.
                         resolvePlate (223) → resolvePlateWithMeta (191), resolveVin (239), visGet (117).
  oem-match.ts         Cœur du cross-matching OEM (aucun appel réseau).
                         normalize (13), getRefs (46), buildOemSet (107), matchAndScoreOemSet (160),
                         SUBCOMPONENT_BLOCKLIST (93), isSubcomponentDescription (101), scoreArticleOemMatch (129).
  category-match.ts    slug catégorie → nodeId TecDoc + helpers matching.
                         UNIVERSAL_CATEGORIES (23, 7 slugs), sharePartType (64),
                         SLUG_NODEID_OVERRIDE (76, ~100 entrées), SLUG_NODEID_OVERRIDE_BY_SEGMENT (262),
                         resolveNodeIds (548, 5 couches), resolveNodeIdsDynamic (585).
  normalize.ts         normalizePartCode (identique à oem-match.normalize).

app/api/
  vehicles/resolve/route.ts   GET plaque|vin → kType (+ cache 30j). APPELÉ par le front (VehicleSearchForms).
  search/results/route.ts     POST plate|vin|ktype → articles + stock. ⚠ CHAÎNE PRINCIPALE UI (page résultats).
                                buildOemSet SANS blocklist (277), PAS de gate linkage, perPage=50.
  search/plate/route.ts       POST plaque → articles + stock. ⚠ LEGACY/MORT (aucun appelant front) ; GET commenté.
                                buildOemSet SANS blocklist (197) + fallback « montrer TOUT le stock » (247-259).
  category/products/route.ts  GET slug+sub+ktype → produits catégorie. Seule chaîne AVEC blocklist+gate.
                                buildOemSet({excludeSubcomponentOems}) (167), gate linkage (307-370), rescousse (287-305).
  vis-quota/route.ts          Quota VIS restant.

components/
  search/VehicleSearchForms.tsx   → fetch /api/vehicles/resolve (30, 236)
  search/…  app/search/results/page.tsx:163 → fetch /api/search/results   ⚠ page résultats plaque
  category/CategoryProducts.tsx:83 → fetch /api/category/products (passe ktype ligne 81)

prisma/ (modèles pertinents)
  VehicleLookupCache   (schema:343) plate→kType, TTL 30j, champ lookups (compteur).
  ProductKtypeOverride (schema:363) (productId,kTypeNumber,status) — compatible|incompatible (49 en prod).
  ProductRiskFlag      (schema:390) marqueur « multi-fit polluter » (19 en prod, traçabilité).
  VisQuotaSnapshot     dernier quota VIS connu.
```

**Constat d'architecture majeur :** il existe **deux chaînes de matching parallèles quasi identiques**
(`/api/search/results` et `/api/category/products`) qui reproduisent le même `buildOemSet` +
`matchAndScoreOemSet`, mais **une seule** (`category/products`) a reçu le durcissement anti-FP
(blocklist + gate). La page de résultats plaque — le point d'entrée le plus visible — utilise la chaîne
**non durcie**.

## 1.2 Flux de données de bout en bout

**a) Plaque → VIS → kType (+ cache 30j)**
1. Front `VehicleSearchForms.tsx:30` → `GET /api/vehicles/resolve?type=plate&q=<plaque>`.
2. `vehicles/resolve/route.ts:23` : clé cache = `q.replace(/[\s\-]/g,'').toUpperCase()` — **retire espaces
   et tirets, PAS les points**. Ex : `DE.683EF` → clé `DE.683EF` ; FNI `3342WY25` → `3342WY25`.
3. Cache hit si `< 30j` (`route.ts:7,30-31`) → renvoie `kTypeNumber` + incrémente `lookups` (34).
4. Miss → `resolvePlate` (`vis.ts:223`) → `resolvePlateWithMeta` (`vis.ts:191`) qui **re-normalise**
   `plate.replace(/[\s\-_.]/g,'').toUpperCase()` (`vis.ts:196`) — **retire AUSSI les points/underscore**.
   ⚠ **Incohérence** : la clé de cache garde le point (`DE.683EF`) mais l'appel VIS l'enlève (`DE683EF`).
   → `GET {VIS_BASE_URL}/api/v1/vrm/fr/{plate}?lang=fr` (`vis.ts:208`), header `X-Api-Key`.
5. kType extrait de `vehicleInformation.ktype` (`vis.ts:167`, nom de champ `ktype` confirmé live).
6. Upsert cache (`resolve/route.ts:55`). Écriture non bloquante.

**b) kType + catégorie → nodeId (mapping des overrides)**
- `resolveNodeIds(ktype, sub)` (`category-match.ts:548`) — 5 couches dans l'ordre : cache process →
  cache segment dynamique → `SLUG_NODEID_OVERRIDE_BY_SEGMENT[slug][kType]` → `SLUG_NODEID_OVERRIDE[slug]`
  (~100 entrées, `category-match.ts:76-258`) → scoring flou des facettes réelles (`getAssemblyGroupFacets`).
- **Consommé uniquement par `/api/category/products`** (`route.ts:76`). `/api/search/results` **n'appelle pas**
  `resolveNodeIds` — il prend `assemblyGroupNodeId` brut du corps de requête (facette cliquée), ou rien.

**c) nodeId → articles**
- `getArticlesByVehicle` (`tecdoc.ts:294`) : un appel `getArticles` avec `linkageTargetId=kType`,
  `linkageTargetType` (défaut `'P'`, `tecdoc.ts:301`), `assemblyGroupNodeIds` (optionnel).

**d) Article → OEM / cross-références**
- `includeOEMNumbers:true` renvoie `oemNumbers[]` par article (`tecdoc.ts:316-320`). Consommés par
  `buildOemSet` (`oem-match.ts:107`). `genericArticles`/`images` selon `fields` ('oem'|'generic'|'full').
- Pas d'appel cross-ref séparé (`getArticleLinkedAll…` **non implémenté**, cf. Partie 3.3).

**e) Catégories universelles (bypass)**
- **Deux listes distinctes, incohérentes** :
  - `UNIVERSAL_CATEGORIES` (slugs, `category-match.ts:23-32`, 7 entrées) → utilisée par `category/products`
    (`route.ts:66`).
  - `UNIVERSAL_CATEGORY_IDS` (IDs numériques, `search/results/route.ts:29-36`) → utilisée par `search/results`.
  Logique : ces produits (huiles, nettoyants, essuie-glaces…) sont hors arbre TecDoc → affichés **sans**
  filtre véhicule (`results:344-346`, `route.ts` chemin universel). Décision **actée** (garde-fou du brief).

## 1.3 Configuration

| Élément | Valeur | Source |
|---|---|---|
| Endpoint catalogue | `POST {BASE}/services/TecdocToCatDLB.jsonEndpoint` — **JSON, Document Literal Bare (DLB)** | `tecdoc.ts:3,207` |
| BASE par défaut | `https://webservice.tecalliance.services/pegasus-3-0` | `tecdoc.ts:192-193` |
| Auth catalogue | header `X-Api-Key: <TECDOC_API_KEY>` | `tecdoc.ts:225` |
| providerId | `TECDOC_PROVIDER_ID` (env, validé) = 25902 | `tecdoc.ts:188-201` |
| `articleCountry` / `lang` | `'FR'` / `'fr'` (DEFAULT_TECDOC_PARAMS) | `tecdoc.ts:181-184` |
| Timeout | 8 s (AbortController) | `tecdoc.ts:216` ; VIS `vis.ts:119` |
| Retries | **aucun** — `tecDocPost` lève `TecDocError` sur `!res.ok` | `tecdoc.ts:240-243` |
| Endpoint VIS | `GET {VIS_BASE_URL}/api/v1/vrm/fr/{plate}?lang=fr`, `X-Api-Key` | `vis.ts:208,127` |
| VIN | `getVehiclesByVIN` sur DLB (`getVehiclesByVIN{provider,vin,lang,linkageTargetCountry}`) | `tecdoc.ts:748-761` |

---

# PARTIE 2 — Inventaire exhaustif des appels API

Toutes les requêtes catalogue passent par `tecDocPost` (`tecdoc.ts:209`) vers le **même** endpoint DLB.

### 2.1 `getArticlesByVehicle` — `tecdoc.ts:294` (recherche d'articles par véhicule)
Appelée par : `search/results:227`, `search/plate:173`, `category/products:87`, `full-qa-validation` (scripts).
Payload type (valeurs réelles capturées, Audi A4 B8 / plaquettes) :
```json
{ "getArticles": {
    "articleCountry": "FR", "provider": 25902, "lang": "fr",
    "perPage": 1000, "page": 1,
    "includeOEMNumbers": true, "includeGenericArticles": true,
    "linkageTargetId": 26848, "linkageTargetType": "P",
    "assemblyGroupNodeIds": [100030] } }
```
- **Champs consommés** : `totalMatchingArticles`, `articles[].articleNumber`, `.oemNumbers[].articleNumber`,
  `.genericArticles[0].genericArticleDescription`, `.dataSupplierId/mfrId/mfrName`, `.images[].imageURL400`
  (`tecdoc.ts:256-283`). **Ignorés** : `articleCriteria`, `pdfs`, `accessoryList`, `partsList`, `misc.*`
  (sauf `articleStatusId` capturé mais inutilisé — Piste 2 rejetée, `tecdoc.ts:59-61`), `referenceType*`
  (Piste 1 rejetée).
- **Pagination** : **un seul appel** `perPage=1000` (défaut `tecdoc.ts:306`) ; `page` jamais itéré.
  `maxAllowedPage`/pages suivantes **non lues**. Si `total > perPage` → **WARN seulement**, fetch partiel
  silencieux (`tecdoc.ts:350-356`). ⚠ Les chaînes `search/*` passent `perPage=50` (`results:103`,
  `plate:133`) → **troncature à 50** sur des catégories à 300-900 articles (cf. Test A : Audi plaquettes
  = 710 articles).
- **Erreurs** : `!res.ok` → `TecDocError` (502 côté route) ; `articles` absent → lève (`tecdoc.ts:339`) ;
  `articles:[]` → renvoie liste vide (pas une erreur). Timeout 8 s → `TecDocError 504`.

### 2.2 `getAssemblyGroupFacets` — `tecdoc.ts:424` (arbre catégories)
```json
{ "getArticles": { "articleCountry":"FR","provider":25902,"lang":"fr","perPage":0,"page":1,
    "linkageTargetId":26848,"linkageTargetType":"P",
    "assemblyGroupFacetOptions":{"enabled":true,"assemblyGroupType":"P","includeCompleteTree":true} } }
```
Consommé : `assemblyGroupFacets.counts[]`. Cache process par `kType:type:country:lang` (`tecdoc.ts:432`).

### 2.3 `inferLinkageTargetType` — `tecdoc.ts:386` (type réel du kType)
```json
{ "getLinkageTargets": { "linkageTargetCountry":"fr","lang":"fr","provider":25902,
    "linkageTargetIds":{"type":"P","id":26848}, "perPage":1,"page":1 } }
```
Lit `linkageTargets[0].subLinkageTargetType`. Cache par kType.

### 2.4 `getVehicleDetails` — `tecdoc.ts:505` (fiche technique)
`getLinkageTargets{linkageTargetIds:{type,id}}` → power, cylindrée, `engineCode`, `subLinkageTargetType`.
`engineCode` → préfixe moteur 3 chiffres pour le scoring (`results:281`, `route.ts`).

### 2.5 `searchArticlesByOem` — `tecdoc.ts:780` (**searchType=1**, fallback OE moteur)
```json
{ "getArticles": { "articleCountry":"FR","provider":25902,"lang":"fr","perPage":50,"page":1,
    "includeOEMNumbers":true, "searchQuery":"A6510107","searchType":1,
    "linkageTargetId":26848,"linkageTargetType":"P" } }
```
Déclenché seulement si `noConfirmedMatch && enginePrefix` (`results:364`, `route.ts` Step C). Résultat
ajouté à l'oemSet **sans** vérification de linkage par article (`results:377`) — mais requête déjà scopée
au kType (`linkageTargetId`).

### 2.6 `countArticleVehicleLinkage` — `tecdoc.ts:830` (**searchType=0 exact**, test de linkage)
```json
{ "getArticles": { "articleCountry":"FR","provider":25902,"lang":"fr","perPage":5,"page":1,
    "searchQuery":"2115201","searchType":0,"searchMatchType":"exact",
    "linkageTargetId":108006,"linkageTargetType":"P" } }
```
Renvoie `totalMatchingArticles`. **C'est la primitive de vérification fiable** (article ↔ véhicule).
Utilisée **uniquement** dans le gate de `category/products` (307-370) et les scripts d'audit. `-1` sur erreur
(`tecdoc.ts:852`) → jamais de masquage sur panne réseau.

### 2.7 Autres
- `getVehiclesByVIN` (`tecdoc.ts:748`) — `getVehiclesByVIN{provider,vin,lang,linkageTargetCountry}`.
- `getMakes`/`getModelSeries`/`getEngines` (`594/632/676`) — sélection manuelle (getLinkageTargets variants,
  `linkageTargetType 'S'`/`'P'`).
- VIS `resolvePlate` — REST (`GET …/vrm/fr/{plate}`), hors DLB.
- **`getVehicleIdsByKTypeNumber` / `getArticleLinkedAllLinkingTarget4` : NON implémentés dans le code**
  (vérifié `grep`). Le premier a été appelé **uniquement** par le harnais d'audit (Partie 4.2).

---

# PARTIE 3 — Points de contrôle critiques

### 1) Filtrage véhicule côté serveur — **OUI (présent partout)**
`getArticlesByVehicle` envoie **toujours** `linkageTargetId` **et** `linkageTargetType` (`tecdoc.ts:330-331`) —
jamais `assemblyGroupNodeIds` seul. Les articles renvoyés **sont** liés au véhicule par TecDoc.
```ts
// tecdoc.ts:330-332
linkageTargetId: kTypeNumber,
linkageTargetType,
...(assemblyGroupNodeIds !== undefined && { assemblyGroupNodeIds }),
```
**Hypothèse « filtrage serveur absent » : INFIRMÉE.** Nuance : la page résultats fait un 1er fetch **sans**
`assemblyGroupNodeId` (toutes catégories, `perPage=50`) puis filtre la **catégorie DB côté client** par
`categoryId` (`results/page.tsx:355`) — le filtre *catégorie* est client, mais le filtre *véhicule* est serveur.
**Impact FP : faible** (ce n'est pas la cause). **Impact troncature : réel** (50 articles, cf. point pagination).

### 2) Types de linkage couverts — **`'P'` partout ; couvre V+L+B**
`getArticlesByVehicle` défaut `'P'` (`tecdoc.ts:301`) ; aucune chaîne ne passe `'V'` seul. `'M'` (moteur)
non utilisé. **Preuve empirique (Test C)** : Trafic III (LCV) kType 105905, plaquettes —
`V → réponse vide`, `P → 346`, `L → 346`. `'P'` couvre donc les utilitaires ; `'V'` seul les exclurait.
**VERDICT : correct.** (`category/products` infère même le type réel via `inferLinkageTargetType`.)

### 3) Vérification linkage article↔véhicule — **NON (chaînes search) / PARTIEL (category)**
Le matching principal affiche un produit sur la seule foi de `crossCode ∩ oemSet` (`oem-match.ts:174-184`),
**sans** vérifier que le n° d'article du produit est lié au kType. La primitive existe
(`countArticleVehicleLinkage`) mais n'est appelée que dans le gate de `category/products`, et **seulement**
pour le sous-ensemble « score=1, ≤2 réfs OE, type différent » (`route.ts:322-329`). `search/results` et
`search/plate` ne l'appellent **jamais**. **C'est le trou central** (cf. Partie 4).

### 4) `searchType` / `searchMatchType` — **sains, non générateurs de FP**
Seules valeurs utilisées : `searchType:0`+`searchMatchType:'exact'` (linkage, `tecdoc.ts:846-847`) et
`searchType:1` (fallback OE moteur, scopé kType, `tecdoc.ts:809-810`). **Aucun** `prefix_or_suffix`,
`searchType 2/10/99`. **VERDICT : non concerné.**

### 5) Gate anti-faux-positifs — **présent sur 1 chaîne / 3, couverture partielle**
- **Localisation** : `category/products/route.ts:307-370` (+ rescousse blocklist 287-305). **Absent** de
  `search/results` et `search/plate`.
- **Signaux** : `score===1` **et** `≤2` réfs OE partagées **et** match **pas** via n° d'article propre
  **et** `!sharePartType(titre, descriptions source)` **et** `countArticleVehicleLinkage(sku,kType)===0`
  **et** `global>0` → masqué (`route.ts:322-357`). Le tout doublé d'une **blocklist de sous-composants**
  côté `buildOemSet` (`oem-match.ts:93-121`, exclut coussinet/joint/valve… de l'oemSet).
- **Bypass** (jamais masqué) : `>2` réfs, **même type** (`sharePartType` vrai), `score≠1`, catégories
  universelles, overrides `compatible`, `linkage global=0` (SKU inconnu → sécurité FN), erreur réseau (`-1`).
- **Compense** : la pollution multi-fit **de type différent** (ex. soufflet STELLOX dans un nœud direction).
  **Ne compense PAS** les FP de **même type** (plaquette↔plaquette) — cf. Test A : **0 FP neutralisé**.

### 6) `buildOemSet` / `getRefs` — normalisation saine, mais matching trop permissif
`normalize` = `toUpperCase().replace(/[^A-Z0-9]/g,'')` (`oem-match.ts:13`) : retire toute ponctuation,
**sans troncature** ; comparaison par **égalité exacte** `Set.has` (`oem-match.ts:176`). Pas de collision
par troncature/préfixe (audité séparément, `docs/audit-sku-troncature.md`). `getRefs` (`oem-match.ts:46`)
combine `sku`+`code`+`crossCode` (split `[,;\r\n]`, strip préfixe marque). Source des réfs matchées :
`articleNumber` (aftermarket) **et** `oemNumbers` (constructeur). **Le risque n'est pas la normalisation
mais la sémantique** : *une* réf OE partagée suffit à matcher (cause directe des FP, Partie 4).

### 7) Résultats par `genericArticleId` en plus du nodeId — **NON**
Le matching ne segmente pas par `genericArticleId` : tous les articles d'un nodeId sont regroupés dans un
seul oemSet (`oem-match.ts:110-121`). Un nodeId contenant plusieurs GenArt voisins mélange leurs OE.
Signal `genericArticleId` **explicitement rejeté** par les données (`category-match.ts:62-63`,
`docs/gate-universel-durabilite.md`). **Contribution FP : mineure** vs le point 3/6.

### 8) Cache — **correctement dimensionné par véhicule**
- `VehicleLookupCache` : clé = plaque → kType (dimension véhicule) ✓ (`schema:343`).
- `nodeIdCache`/`segmentNodeIdCache` : clé `${ktype}:${sub}` ✓ (`category-match.ts:549`).
- `getLinkageCached` (gate) : clé `(productId,kType)` ✓ (`route.ts:289`).
- `vehicleDetailsCache`/`assemblyGroupCache`/`kTypeLinkageCache` : clé kType ✓ (`tecdoc.ts:167-171`).
- Les **articles** ne sont **pas** cachés entre requêtes (fetch par requête) → pas de propagation de FP.
**VERDICT : pas de cache « sans dimension véhicule ». Non concerné.**

---

# PARTIE 4 — Tests empiriques (exécutés en réel)

Harnais : `scripts/audit/run.ts` (LECTURE SEULE, n'importe que le code existant). Payloads bruts :
`scripts/audit/.audit-raw.json`. Résultats : `scripts/audit/part4-results.json`, `part4-testB.json`.

## 4.1 Reproduction de faux positifs — 5 véhicules × 4 catégories

Méthode : pour chaque (véhicule, catégorie), `getArticles(linkageTargetId+P+nodeId, perPage=1000)`, puis
matching **sans gate** (= `/api/search/results`). Chaque produit affiché **non** matché par son propre
n° d'article est confronté au **linkage réel** `countArticleVehicleLinkage(sku,kType)` :
`here=0 & global>0` ⇒ **faux positif prouvé** (article connu de TecDoc mais **non lié** à ce véhicule).
Colonne « gate » = combien le gate/blocklist de `category/products` **aurait** masqués.

| Véhicule (kType) | Catégorie | Art. TecDoc | Stock affiché (sans gate) | dont **FP prouvés** | Neutralisés par le gate |
|---|---|---|---|---|---|
| Mercedes C S205 (108006) | plaquettes-de-frein | 551 | 11 | **8** | **0** |
| Mercedes C S205 (108006) | courroie access. | 339 | 2 | **2** | **0** |
| Audi A4 B8 (26848) | plaquettes-de-frein | 710 | 17 | **8** | **0** |
| Audi A4 B8 (26848) | courroie access. | 720 | 6 | **5** | **0** |
| Audi A4 B8 (26848) | filtres-air | 141 | 11 | **1** | **0** |
| Peugeot 208 (8684) | plaquettes-de-frein | 646 | 17 | **9** | **0** |
| Peugeot 208 (8684) | courroie access. | 833 | 2 | **2** | **0** |
| Trafic III (105905) | plaquettes-de-frein | 346 | 5 | **2** | **0** |
| Trafic III (105905) | courroie access. | 295 | 3 | **3** | **0** |
| Ducato (19977) | plaquettes-de-frein | 921 | 9 | **1** | **0** |
| Ducato (19977) | courroie access. | 784 | 1 | **1** | **0** |

**Total : 42 faux positifs prouvés ; 0 neutralisé par le gate existant** (tous de **même type** de pièce →
garde-fou `sharePartType` les laisse passer). Les catégories `filtres-air`/`amortisseur` sont plus propres
(matching surtout par n° d'article propre). Preuve brute — mécanisme (extrait `part4-results.json`) :

```
Audi A4 B8 (26848) / courroie access. :
  #221 529050010 "Kit de courroie d'accessoire INA 529 0..."
     via [06H903137C]  here=0  global=2  source=[Courroie trapézoïdale à nervures]
  → l'INA 529050010 (courroie d'un AUTRE véhicule) matche l'Audi car il partage LA réf OE 06H903137C
    avec une courroie du nœud Audi. Son propre n° d'article n'est PAS lié à 26848 (here=0).

Mercedes C S205 (108006) / plaquettes :
  #495 2115201 "Jeu de plaquettes TEXTAR 2115..."
     via [LP3642, A0004208103, 0004206502]  here=0  global=3  source=[Kit de plaquettes de frein]
```
Payload de vérification correspondant (`.audit-raw.json`, searchType=0 exact) :
```json
{ "request": { "getArticles": { "searchQuery":"529050010","searchType":0,"searchMatchType":"exact",
     "linkageTargetId":26848,"linkageTargetType":"P","provider":25902 } },
  "responseSummary": { "totalMatchingArticles": 0 } }   // here=0 → NON lié à l'Audi
```

## 4.2 kTypes suspects (`getVehicleIdsByKTypeNumber`, `carType:'V'`)
| kType | `carName` retourné | attendu | ✓ |
|---|---|---|---|
| 992 | OPEL ASTRA J Sports Tourer (P10) 1.7 CDTI | Astra J | ✓ |
| 733 | PEUGEOT 508 I (8D_) 2.2 HDi | 508 I | ✓ |
| 2481 | PORSCHE CAYENNE (92A) 3.0 Diesel | Cayenne 92A | ✓ |
| 5853 | RENAULT SCÉNIC III (JZ0/1_) 1.5 dCi | Scénic III | ✓ |

Les 4 kTypes sont **corrects** (mapping plaque→kType fiable). NB : `getVehicleIdsByKTypeNumber` exige
`countriesCarSelection` **et** `carType` (sinon HTTP 400) — méthode non utilisée en prod ; le code obtient
le même résultat via `getLinkageTargets` (`getVehicleDetails`).

## 4.3 Couverture LCV (Trafic III 105905, plaquettes)
| `linkageTargetType` | `totalMatchingArticles` |
|---|---|
| `V` (VP seul) | **∅ (réponse vide)** |
| `P` (agrégat) | **346** |
| `L` (LCV) | **346** |
`'P'` (défaut du code) couvre l'utilitaire à l'identique de `'L'`. **`'V'` seul l'exclurait totalement.**
Le code est correct sur ce point.

---

# PARTIE 5 — Synthèse & verdict

## 5.1 Causes racines candidates

| # | Cause | Preuve | Sévérité | Corrigible sans refonte ? |
|---|---|---|---|---|
| C1 | **Matching = « partage ≥1 réf OE »** (test d'appartenance à l'oemSet) → FP de **même type** massifs | `oem-match.ts:174-184` ; Test A : 42 FP prouvés | **BLOQUANT** | Oui (primitive `countArticleVehicleLinkage` existe) — mais change la sémantique |
| C2 | **Gate branché sur 1 chaîne / 2** ; page résultats plaque `/api/search/results` **sans** gate ni blocklist | `results/route.ts:277` vs `route.ts:167,307` | **MAJEUR** | Oui (unifier les chaînes) |
| C3 | **Gate ne couvre pas le même type** (`sharePartType`) — 0/42 FP neutralisés | `category-match.ts:64-68` ; Test A col. « gate » | **MAJEUR** | Oui (voir C1) |
| C4 | **Troncature `perPage=50`** dans les chaînes search (catégories à 300-900 articles) → oemSet incomplet (FP **et** FN) | `results:103`, `plate:133` vs `tecdoc.ts:306` | Majeur | Oui (trivial : `perPage=1000`) |
| C5 | **`/api/search/plate` mort** (fallback « montrer tout le stock ») + 2 listes universelles divergentes | `plate:247-259` ; `results:29` vs `category-match:23` | Mineur | Oui (supprimer/unifier) |
| C6 | **Incohérence normalisation plaque** (cache garde `.`, VIS l'enlève) → doublons de cache | `resolve:23` vs `vis.ts:196` | Mineur | Oui (trivial) |
| C7 | Pagination : `total>perPage` non gérée (WARN only), `maxAllowedPage` ignoré | `tecdoc.ts:350-356` | Mineur | Oui |

## 5.2 Verdict : **CORRIGER l'existant** (pas de refonte complète)

**Justification.** L'intégration API elle-même est **correcte et conforme** à Pegasus 3.0 : bon endpoint
DLB, `linkageTargetId`+`linkageTargetType` systématiques (filtrage véhicule serveur **présent**), `'P'`
couvrant les LCV (prouvé), auth/caches/`searchType` sains, mapping kType fiable. **La refonte n'est pas
justifiée** : le problème n'est pas « comment on appelle TecDoc » mais **« comment on décide qu'un produit
du stock est compatible »** côté client — et la brique de la bonne décision (`countArticleVehicleLinkage`,
searchType=0) **existe déjà** et est **prouvée** (Test A l'utilise comme oracle).

**Le seul élément qui ressemble à une « refonte » est la sémantique de matching** (C1/C3), mais elle se
corrige dans le module existant `oem-match.ts` sans toucher l'infra.

### Plan de correction recommandé (par priorité / effort)

1. **Unifier les deux chaînes de matching** (C2, C5) — extraire le pipeline durci de `category/products`
   (blocklist + gate + rescousse) dans une fonction partagée et la brancher sur `/api/search/results` ;
   supprimer `/api/search/plate` (mort). *Effort : 1–2 j. Gain immédiat : la page résultats cesse d'être
   la chaîne non durcie.*
2. **`perPage=1000`** dans les chaînes search + gérer `total>perPage` (pagination ou avertissement dur)
   (C4, C7). *Effort : 0,5 j.*
3. **Changer le critère PRIMAIRE de compatibilité** (C1, C3) — un produit est **« compatible confirmé »**
   seulement si son n° d'article propre est dans l'ensemble d'articles du véhicule **ou**
   `countArticleVehicleLinkage(sku,kType)>0`. Les matches **OE-seuls** (même ou autre type) sont
   **rétrogradés** en « compatibilité à vérifier » (badge existant `compatibilityUncertain`,
   `results/route.ts:58`) au lieu d'être affichés comme confirmés. Cela **élimine les 42 FP** sans faux
   négatif (les produits restent visibles, mais signalés). Coût runtime : 1 appel searchType=0 par
   candidat OE-seul → **mis en cache** `(productId,kType)` (mécanisme `getLinkageCached` déjà en place).
   *Effort : 2–4 j (implémentation + cache + validation FN sur le panel `full-qa-validation.ts`).*
4. **Nettoyages** : unifier les listes universelles, corriger la normalisation plaque (C5, C6). *Effort : 0,5 j.*

**Effort total estimé : ~1 semaine** (1 dév), sans interruption de service, réversible par flag.

### Option alternative (refonte du flux de recherche) — **non recommandée**
Remplacer le cross-matching OE par une résolution stricte « article TecDoc lié → produit stock » (jointure
sur n° d'article uniquement, abandon du `crossCode`). *Effort : 3–4 semaines*, **risque de faux négatifs
élevé** (on perd les produits compatibles via cross-référence OE non catalogués pour le kType — décalage
OE/kType confirmé par TecAlliance). La correction #3 ci-dessus obtient 90 % du bénéfice pour 20 % du coût
et **conserve** ces produits (badge « à vérifier »).

## 5.3 Ce que le gate « compense » réellement (réponse à la question du brief)
Le gate compense **la pollution multi-fit de TYPE DIFFÉRENT** (un sous-composant universel ou une pièce
d'une autre famille qui partage une réf OE), et **uniquement dans `/api/category/products`**. Il **ne
compense pas** (a) l'absence de gate sur la page résultats plaque, ni (b) les faux positifs de **même
type** (plaquette↔plaquette, courroie↔courroie), qui constituent l'essentiel des « faux positifs massifs »
observés (Test A : 42/42 de même type, 0 neutralisé). Le filtrage serveur véhicule n'est **pas** absent ;
c'est le **critère de compatibilité côté client** (appartenance à un ensemble d'OE partagés) qui est trop
permissif.

---

### Annexe — fichiers d'audit ajoutés (aucune modif du code existant)
- `scripts/audit/test-vehicles.csv` — jeu de test (98 véhicules).
- `scripts/audit/run.ts` — harnais Tests A/B/C (lecture seule).
- `scripts/audit/.audit-raw.json` — 111 paires requête/réponse TecDoc brutes.
- `scripts/audit/part4-results.json`, `part4-testB.json` — résultats structurés.
