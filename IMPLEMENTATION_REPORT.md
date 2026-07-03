# IMPLEMENTATION_REPORT — MATCHING_V2 (linkage-primaire)

> Suite de `AUDIT_TECDOC.md` (42 FP prouvés). **PR non mergée — revue humaine d'abord.** Feature flag
> `MATCHING_V2` (off = comportement legacy inchangé). Rollout progressif. DB DigitalOcean, TecDoc live.

## 1. Décisions prises

- **Vérité de compatibilité = set d'articles liés serveur TecDoc P ∪ M** (moteurs), pas « partage ≥1 OE ».
  Aucune vérification de linkage par article au runtime (interdit) : le set filtré serveur EST la vérité.
- **Résolution moteurs via `type:'P'`** (et non `'V'` codé en dur) : `'P'` résout les moteurs pour VP **et**
  LCV (prouvé Transit 101110, Mégane 117855) → **chemin unique, sans inférence**. `'V'` renvoie vide pour les LCV.
- **4 tiers → 3 niveaux visibles + masqué** (décision Andrij, option B, `docs`/`V2_CHECKPOINT.md`) :
  | Tier | Critère | UI | Vendu sûr ? |
  |---|---|---|---|
  | LINKED | n° d'article propre (sku/code) ∈ set lié P∪M | **Compatible** | ✅ oui |
  | OE_MULTI | ≥2 réfs OE (crossCode) ∈ oeIndex | Compatibilité **probable — à vérifier** | non |
  | OE_SINGLE | 1 réf OE ∈ oeIndex | Compatibilité **incertaine** | non |
  | NO_MATCH | rien | masqué | — |
  Tri : LINKED → OE_MULTI par `sharedTotal` desc (ranking, jamais un gate) → OE_SINGLE. CDS/PDS = tie-breaker intra-tier.
- **Pourquoi pas OE_MULTI = « compatible » (spec initial)** : les données montrent que ça **réintroduit les FP**
  (compresseurs multi-fit partageant ≥2 OE) — cf. `V2_CHECKPOINT.md`. Le co-article n'isole pas (FP à 53 OE
  communes sur 1 article = équivalents OE non liés par TecDoc). Seul LINKED est fiable.
- `normalizeRef` **unique et partagé** (`lib/matching/normalizeRef.ts`), byte-identique aux normalisations
  de matching existantes. Tests unitaires : 8/8 (espaces internes, slash, pas de troncature).

## 2. Architecture livrée

```
lib/matching/
  normalizeRef.ts   normalisation unique (uppercase + strip non-alphanum, sans troncature)
  engine.ts         fetchLinkedArticleSet (P∪M, pagination réelle), getEngineIds (type P),
                    getTecdocVersion (getPegasusVersionInfo2), decideProduct (3 niveaux), compareDecisions
  cache.ts          getCachedLinkedSet — mémoire + Prisma versionné, SWR, concurrence ≤3, TTL 30j, repli robuste
  apply.ts          classifyStock — POINT D'ENTRÉE UNIQUE (routes)
app/api/
  category/products/route.ts   → branche MATCHING_V2 (apply.classifyStock)
  search/results/route.ts      → branche MATCHING_V2 (apply.classifyStock), même moteur
  search/plate/route.ts        → fallback « montrer tout le stock » SUPPRIMÉ (interdit)
prisma/  TecdocLinkedSetCache (migration additive 20260703140000)
```

## 3. Pagination TecDoc

- `perPage` max éprouvé = **1000** (utilisé partout sans erreur) ; boucle sur `page` jusqu'à `maxAllowedPage`.
- Garde-fou dur : **5000 articles** par (kType, nodeId) → `meta.truncatedHard` (à logger si atteint).
- La troncature `perPage=50` du flux `search/results` ne s'applique plus au matching sous V2 (le set lié
  est paginé intégralement ; le fetch `perPage=50` legacy ne sert plus qu'aux cartes catalogue d'affichage).

## 4. Métriques avant / après

### 4.1 Test A (42 FP prouvés de l'audit) — critère : 42/42 hors « Compatible »
`scripts/audit/v2-testA.ts` (baseline oemSet complet perPage=1000, comme l'audit).

**Résultat : 43/43 FP retirés du niveau « Compatible » → ✅ OK.** (43 = les 42 de l'audit + 1, léger drift
stock/données TecDoc depuis l'audit ; **0** FP reste au niveau « Compatible ».) Garantie structurelle : un
FP matche par OE partagée et **jamais** par son propre n° d'article → il n'est jamais LINKED ; il réapparaît
en « probable/incertaine » (conforme au critère).

### 4.2 Cas client (5 véhicules, `scripts/audit/v2-clientcases.ts`)
Distribution (somme) : **Compatible=19 · probable=103 · incertaine=16 · masqué=2786.**
**FP au niveau « Compatible » = 0.** Apport set 'M' = **+113 articles liés** (dont les filtres carburant
Mégane IV FEBI/BLUE PRINT/PURFLUX liés uniquement au moteur, invisibles au flux P-seul).
Revue pièce par pièce pour calibration : `scripts/audit/ANDRIJ_REVIEW.md`.

### 4.3 Appels TecDoc par recherche
- À froid (cache vide), par (kType, nodeId) : 1 `getLinkageTargets` (moteurs) + 1..N pages P + (1..N)×moteurs pages M.
  La plupart des véhicules ont 1-2 moteurs → typiquement 3-5 appels/catégorie.
- À chaud : 0 appel (mémoire) ou 1 lecture DB (cache versionné). Concurrence des builds plafonnée à 3.
- Invalidation : changement de `dataVersion` TecDoc (getPegasusVersionInfo2, ex. « 07-2026-b2044r5 ») → nouvelle clé.

## 5. Compteur set 'M' (anti-régression du décalage OE/kType)
`mExtra` (articles apportés par 'M', absents de P) mesuré non nul partout où attendu (Mégane IV : +24/+9/+32
sur les filtres). Cf. `CLIENT_CASES.md` colonne `M+`. Un `mExtra=0` généralisé serait suspect → surveillé au batch.

## 6. Cas limites (item 15)
- **Normalisation plaque** DE.683EF / 3342WY25 : VIS normalise `[\s\-_.]` (retire le point) ; le cache
  `vehicles/resolve` garde `[\s\-]` (point conservé) → **incohérence documentée** (doublon de cache possible),
  hors périmètre matching. FNI `3342WY25` sans séparateur → identique. _(à corriger séparément, cf. AUDIT §C6)._
- **Piaggio X8 (BK634VN) / Aixam (FG269YW)** : dégradation propre attendue (peu/pas d'articles liés → masqué,
  jamais de FP ni de fallback catalogue). Vérifié au batch (RESULTS_V2.md).
- **Sprinter Châssis (FF003AW)** : couverture `type:'P'` (agrégat) confirmée pour les LCV/châssis.

## 7. Reste à faire avant merge (revue humaine)
- Appliquer la migration `20260703140000_add_tecdoc_linked_set_cache` au déploiement (additive, sûre).
- Rendu UI des 3 niveaux (badges) côté front (`compatibility.level/label`).
- Calibration Andrij (ANDRIJ_REVIEW.md) → éventuelle promotion des « probables » à forte évidence.
- Retrait éventuel de la route morte `search/plate` (fallback déjà neutralisé).
