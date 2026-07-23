# V4 — Runbook de bascule (jour J) + re-build mensuel — 2026-07-12

Document opérationnel. **La bascule reste un GO séparé**, conditionnée au **verdict Andrij** (V4 net-positif ?).
Rien ici ne s'exécute automatiquement. Aucun Force Rebuild sans validation.

## 0. Prérequis AVANT tout GO de bascule
- ✅ **Verdict Andrij** sur l'échantillon (`docs/V4_ANDRIJ_FACING.md`) : le taux de vrais FN (P1) est acceptable,
  le taux de FP V3 retirés (P2) confirme le gain de précision. Sinon → NE PAS basculer (garder V3 + overrides).
- ✅ **Réconciliation upstream** : `feature/matching-v4` est basée sur `feature/tecdoc-integration` (fork), en
  **retard ~40 commits sur `upstream/main`** (route.ts, product-sale…). Le code V4 est mergé d'abord dans
  tecdoc-integration (fast-forward). La divergence upstream se règle **au moment de la future PR
  tecdoc-integration → main** : après ce merge, **re-résoudre les conflits éventuels sur `route.ts`
  (branche V4 vs product-sale) PUIS re-lancer `npm run v4:regression`** — les 13 assertions doivent RE-PASSER
  sur le code réconcilié avant tout déploiement (le merge upstream peut avoir déplacé la logique du route).
- ✅ **Gate par catégorie implémenté** (⚠ le flag `MATCHING_V4` actuel est **GLOBAL** — toutes catégories à la
  fois). Pour une bascule progressive, ajouter d'abord un gate `MATCHING_V4_CATEGORIES` (liste blanche de slugs)
  dans `route.ts` : `const v4on = MATCHING_V4() && v4CategoriesAllow(sub||slug)`. **Sans ce gate, la bascule est
  tout-ou-rien.**

## 0bis. Checklist PR — DÉPENDANCES RUNTIME (obligatoire avant tout commit/PR)

Post-incident 2026-07-23 (cert supprimé du suivi → ENOENT → 500 site-wide, digest 1920719292). Certaines
dépendances de prod ne vivent QUE dans une variable d'env DO (invisibles au repo). **Toute suppression / renommage
de fichier doit être grepée contre les références de config runtime AVANT de committer :**

```bash
# 1) Lister les fichiers supprimés/renommés dans le diff
git diff --cached --name-status | grep -E '^(D|R)'
# 2) Pour CHAQUE fichier supprimé, grep son chemin dans les références runtime (repo + rappel : vérifier le DATABASE_URL DO !)
grep -rn "<chemin-du-fichier>" --include='*.ts' --include='*.js' --include='*.json' --include='*.prisma' --include='*.env*' --include='*.yml' . | grep -v node_modules
```

Références runtime CONNUES à ne jamais casser :
- **`prisma/ca-certificate.crt`** — référencé par le **`DATABASE_URL` prod DO** (`sslrootcert=./prisma/ca-certificate.crt`,
  chemin relatif résolu au runtime par PrismaPg/pg). DOIT rester TRACKÉ + déployé. Cf. `docs/CONFIG_MIGRATION.md`.
- `lib/matching/sku-legacy-index.json`, `lib/matching/shafer-cross.json`, `lib/matching/brand-taxonomy.json`,
  `docs/cross-artifacts/brands_to_map.json` — index/données chargés au runtime par le matching.
- Fixtures/snapshots référencés par les scripts pérennes (ex. `scripts/data/allstock.snapshot.tsv.gz`).

⚠️ Le grep repo ne suffit PAS pour les refs en **env var** (DATABASE_URL, secrets DO) : vérifier explicitement
qu'aucun fichier supprimé n'est cité dans la config DO (Settings → env). En cas de doute → NE PAS supprimer.

## 1. Pré-flight (jour J, avant activation)
1. **`npm run v4:regression`** → **toutes assertions PASS** (sentinelles anti-pollution + FN cap + intégrité index).
   Si un seul FAIL → STOP.
2. **Couverture complète** (`/matching-health`, section Couverture V4) : vérifier que
   `v4_pair_primary + v4_pair_tolerant + v3_fallback + excluded_chemistry = total stock` (aucun produit « perdu »).
   Les `v3_fallback` restent affichés via V3 (PAS masqués) — c'est le point I8. Exporter le CSV pour trace.
3. **Produits actifs hors catégories fonctionnelles = 0** : aucun produit actif+en-stock dans une catégorie ni
   V4-résolue ni v3_fallback ni chimie (sinon il serait invisible). Contrôle : la somme §1.2 == `COUNT(*) actifs en stock`.
4. **VIS quota** (`/visquota`) sain : V4 n'ajoute pas d'appel VIS (cache plaque→kType inchangé), mais vérifier
   la marge avant tout pic de trafic.
5. **`getVersion` TecDoc == version de build de l'index** (`meta.resolutionVersion` cohérent avec le dernier build).

## 2. Activation
- **Ordre recommandé** (si gate par catégorie) : d'abord les **catégories moteur-spécifiques / filtres**
  (carburant, huile, air, habitacle) où le gain de précision V4 est le mieux prouvé et le risque FN le plus bordé ;
  puis **plateforme** (freins, roulements, suspension) après 48 h sans incident ; chimie = inchangée (universel).
- Activation = poser `MATCHING_V4=on` (+ `MATCHING_V4_CATEGORIES=<slugs>` si gate). **Vérifier le log de startup** :
  `MATCHING_V2: ON · … · V4: ON`.
- `own_ref_tolerant` : actif par défaut. Si PROD_VERIFY révèle des FP dus à ce canal ref-only → le couper SEUL
  avec `MATCHING_V4_NO_TOLERANT=on` (le reste de V4 reste actif).

## 3. PROD_VERIFY (post-bascule, sur la VRAIE prod)
- Rejouer les **fixtures en prod** (mêmes 6 véhicules) : sentinelles absentes, 3 FN présents, **trio Mégane**
  (101654 absent via denylist, FM834 présent via allowlist, FCS921 absent). Doit correspondre au shadow.
- **Spot-check end-to-end** 5-10 plaques réelles (parcours utilisateur) : les produits attendus s'affichent,
  pas de catégorie vidée à tort.
- **Compteurs** : nombre de produits affichés par catégorie vs pré-bascule — une chute massive inattendue sur une
  catégorie plateforme = signal FN.
- Surveiller **24-48 h** : taux d'erreur `/api/category/products`, latence (l'appel combiné ajoute P + n×M chunkés),
  quota VIS, retours Andrij/support « pièce manquante ».

## 4. Critères de ROLLBACK (→ `MATCHING_V4=off`, instantané, restaure V3)
- Retours terrain « pièce compatible non affichée » (FN) sur une catégorie → rollback de CETTE catégorie
  (retirer son slug de `MATCHING_V4_CATEGORIES`) ou global.
- Chute > seuil du nombre de produits affichés sur une catégorie plateforme (freins/roulements) sans explication.
- Pic d'erreurs ou de latence sur le route (échec appel combiné TecDoc).
- Anomalie quota VIS.
- **Rollback = mettre le flag off.** Flag off = V3 strictement inchangé, effet immédiat (pas de rebuild du matching).
  Les FP ponctuels résiduels restent gérables par `productKtypeOverride` (denylist), sans rollback global.

## 5. Re-build mensuel de l'index (dérive TecDoc)
**Déclencheur** : changement de `getPegasusVersionInfo2().dataVersion` (mensuel). Un job (cron/CI) le vérifie
hebdomadairement ; sur changement :
1. Export du stock prod actif → `/tmp/allstock.tsv`.
2. `python3 scripts/v4_build_index.py` (builder v3 : identité primaire complète + own_ref_tolerant).
3. `python3 scripts/v4_gen_runtime_index.py` → nouvel `lib/matching/sku-legacy-index.json`
   (nouveau `resolutionVersion` → cache V4 `s4-{tecdocVersion}-{resolutionVersion}` invalidé naturellement).
4. **`npm run v4:regression`** → **doit PASSER**. Si FAIL (nouvelle pollution primaire, sentinelle qui casse) →
   **BLOQUER le déploiement**, investiguer (nouveau pollueur à reclasser dans `brand-taxonomy.json` ?).
5. Commit du nouvel index + PR + deploy (flag reste dans son état courant).
- **Effet attendu** au fil des mois : couverture `v4_pair` monte, population `v3_fallback` **décroît**
  (surveiller sur `/matching-health`). Si elle stagne/monte → signal d'un problème de résolution.

## 6. Invariants à ne jamais violer
- Flag off = neutralité stricte (V3 inchangé). Toute PR V4 reste **draft/WIP tant qu'Andrij n'a pas validé + PROD_VERIFY OK**.
- Aucun **Force Rebuild** hors procédure. Les overrides (`productKtypeOverride`) restent le **dernier filtre**, inchangés.
- `MATCHING_V4_NO_TOLERANT` = disjoncteur du seul canal ref-only, sans toucher au reste.

---

## JOURNAL — Mise en prod denylist triage (2026-07-14)

**Opération** : application des denylists T2-dur + Andrij sur `productKtypeOverride` (prod DO `defaultdb`).
Séquence stricte à gates chiffrées, exécution autonome (aucune improvisation).

- **Paires appliquées** : **321 overrides `incompatible`** insérés — `triage-t2dur-2026-07-14` = 315, `triage-andrij-2026-07-14` = 6.
- **Convergence** (1) : `5700237ASX·kt59067` (productId 42) était déjà `incompatible` (batch QA 2026-06-30) → note tracée double source `« … + confirmé ANDRIJ 2026-07-14 »` (seule écriture de note, réversible).
- **Ambigus levés** (décision user) : `SA182·kt2481` → productIds **4763 + 3019** ; `SAK8·kt31136` → **4762 + 1187** (une pièce incompatible l'est sous toutes ses identités catalogue).
- **Introuvables hors catalogue prod** (aucun insert, documentés) : `19-171593·kt16882` (BILSTEIN), `24.0112-0212.1·kt33866` (ATE).
- **Dédup catalogue `SKU-178…` = backlog, hors scope denylist.**
- **Allowlist FM834 intacte** (compatible, jamais écrasée). Les 3 FN-cap (FOE441D/FOE441DH/SB23723) sans override.

**Sondes** (`scripts/v4_qa_probe.py`) :
- *avant* : LP1920 **présent**, FOE441D/FOE441DH/SB23723 **présents** (baseline attendue).
- *après* : les **12 FP Andrij absents** (LP1920 disparu via denylist), 3 FN-cap **présents**, Δ `55508|plaquettes 16→15`. **100 % PASS**.

**Commit poussé** : `c8dae05` → `origin/feature/tecdoc-integration` (fast-forward, sans force). Flag off, comportement neutre.

**Rollback** (réversible à 100 %) : `DATABASE_URL=<prod> npx tsx scripts/v4_rollback_denylist.ts --apply`
→ supprime les 321 tagués + réverte la note de convergence. `--source=t2dur|andrij` pour cibler une partie.

### Correctif 2026-07-14 (soir) — 2 FP « introuvables » = échec de résolution de format
Les 2 « introuvables » de l'apply denylist du 14 (`19-171593`·kt16882, `24.0112-0212.1`·kt33866)
**n'étaient PAS des absences catalogue** : les produits existent (codes stockés `19171593` / `24011202121`,
id 4831 / 745), mais la résolution ref→productId en **exact-match** ratait le format tiret/point.
Constat via la sonde LIVE (ils s'affichaient encore en prod). **Correctif systémique** : résolution
**normalisée** (strip séparateurs, case-insensitive, index sku+code) dans `v4_apply_denylist.ts`.
Re-scan complet des CSV (denylist T2DUR+ANDRIJ) : **seules ces 2 réfs** étaient concernées → denylistées
(incompatible, note `triage-andrij-2026-07-14`). **Prod : denylist 321→323, allowlist 308, FM834 intact.**
Les 12 FP Andrij sont désormais tous neutralisés.

### Bascule V4 EFFECTIVE — 2026-07-14/15
**`MATCHING_V4=on` actif en prod** via **PR #63** (`feature/matching-v4` → `main`, build `3c59989`) : moteur pair-based
branché (`route.ts:179` → `classifyStockV4`), index `sku-legacy-index.json` inchangé. Confirmé par le comportement
live (FE33826D caché par V4 · FM834 gardé visible par allowlist · FM921 caché).

**Sonde live post-bascule (`scripts/v4_live_sonde.py`) = ✅ PASS** (référence : `audit_logs/triage/live_sonde_postbascule.txt`) :
- 12 FP Andrij absents (denylist 323, dont 19-171593/24.0112 après correctif de format) ;
- FN-cap FOE441D/FOE441DH présents ;
- **10 statu-quo de référence restent présents sous V4** → l'allowlist statu-quo protège la zone grise (zéro FN sur les pièces en stock) ;
- FE33826D/FM921 absents (Option B).

**SB23723 — artefact, PAS un FN** : (1) l'assertion régression `kt101110` était le **mauvais kType** (SB23723 est un pad
Mégane `kt31536`, pas Transit) ; (2) sur `kt31536` il est **hors stock** (`quantityStock=0`) → filtré comme fantôme
(`route.ts:126`), donc live-invisible même si V4 le lie. Assertions corrigées (régression → kt31536 shadow-level ;
sonde live → SB23723 retiré des FN-cap). Preuve d'origine = V4-gain shadow `v4_pair` sur kt31536.

**Dette : branche `feature/tecdoc-integration` en retard sur `main`** (tout PR #41→#63 : product-sale, home, banner,
repair-order, product-search async, migrations…). **Rattrapage à planifier** avant tout futur build depuis cette branche.

### Cas FA-067-BG résolu + denylist SB24008 — 2026-07-15

**FA-067-BG = PLAQUE du Fiat Doblo Cargo `kt119852`, PAS une réf pièce.** Le « поганий підбір » signalé par Andrij
portait sur **ce véhicule**, pas sur un code catalogue à retrouver. La re-recherche `FA067BG` (exacte, fuzzy, cross-OE)
restait vide car ce n'est pas un article — c'est l'immatriculation qui désigne le kType à auditer. Levée d'ambiguïté
définitive : **le vrai signal = un mauvais fit SUR le Doblo**, à chercher par triage des pièces affichées sur `kt119852`.

**FP réel trouvé et traité : `SB24008`** (Shafer, « Plaquettes arrière avec plaque », id 2327 · identité cross VALEO 872008,
dims **L102·H50·É19**). Le véhicule Doblo a des plaquettes arrière LINKED de **L[137–156,5]·H[57–71]** → SB24008 est
**physiquement trop petit sur 2 dimensions** (T2-dur). C'est une **sur-déclaration** du legacyArticleId Shafer (fichier
large). **Denylisté** : `productKtypeOverride(id 2327, kt119852, incompatible, note='triage-t2dur-2026-07-15')`.
→ **Prod : denylist 323 → 324**, allowlist 308, FM834 intact. **Vérifié live** : SB24008 **absent** de `kt119852·plaquettes`.

**Récidive SB24008 (panel + live)** : le même legacyArticleId affiche SB24008 sur **18 combos panel** (tous plaquettes).
Triage T2 par véhicule → **9 FP additionnels prouvés** (`kt15965, kt19354, kt19413, kt30942, kt32870, kt34931, kt101110,
kt107941, kt131250` — largeur/hauteur hors gabarit LINKED) + 8 INDÉCIDABLE (T2 MATCH → laissés visibles, prudence Shafer).
Live confirmé : SB24008 **présent** sur kt101110/kt19413/kt15965 (FP client-facing). **Dry-run** :
`docs/DENYLIST_SB24008_RECIDIVE_2026-07-15.csv` (9 paires) — **APPLY EN ATTENTE DE GO** (`scripts/v4_recidive.py`).

**Statu-quo Doblo vérifié** : les 6 pièces zone-grise de `kt119852` (`530069130, SX3773, SX1612, FM566, FOE3553D, 171745`)
sont **toutes `compatible · statuquo-pending-andrij`** (allowlist, visibles) — **aucune n'est denylistée**, aucun conflit
avec SB24008. État kt119852 : 19 overrides (3 legacy QA + 4 t2dur-07-14 + **1 t2dur-07-15 SB24008** + 11 statuquo).

### Fix granularité de type habitacle (outil seul, zéro prod) — 2026-07-15

Le triage T2 était **trop strict sur le TYPE** de filtre d'habitacle : `SAK306` (« filtre à charbon actif avec polyphénol »)
était classé FP alors que ses dimensions **fittent** le Doblo (L215∈[175–265]·H21∈[20–30]). Cause : comparaison de type
en exact-match, sans hiérarchie. **Fix** (`scripts/v4_triage.py`, `norm_filter_type`) : les **variantes de charbon actif**
(polyphénol/antibactérien/biofonctionnel/antiallergène…) sont **repliées sur la famille de base « charbon actif »**
(`'charbon actif avec polyphénol' ⊆ 'charbon actif'`). **Portée volontairement étroite** : charbon ≠ particules/pollen
(familles distinctes) **reste** un mismatch → on ne relâche pas les vraies divergences.

- **Validation** : `SAK306·kt119852` bascule **FP_PROUVÉ → INDÉCIDABLE** (T2 = MATCH). Faux-FP corrigé.
- **Re-scan denylist T2-dur (58 paires habitacle, seule catégorie affectée)** via `scripts/v4_denylist_rescan.py` :
  **0 candidat au rollback**. Chaque entrée garde une **preuve dimensionnelle indépendante** (ex. `48540` : le type
  « antibactérien » est désormais toléré mais `width=173∉[180]` prouve seul le FP). Les 2 seules entrées « type-only »
  (`SA667/SAK120·kt34725`) sont *charbon ∉ [particules, cartouche]* = charbon-vs-particule, **non** une spécialisation
  charbon → **correctement maintenues** denylistées.
- **Conclusion** : le fix corrige l'**outil** (plus de faux-FP type SAK306 aux prochains scans) **sans invalider la
  denylist actuelle**. Aucun rollback nécessaire.

**Outillage MàJ** : `v4_apply_denylist.ts` dérive désormais la **date de note du nom de CSV** (`DENYLIST_*_YYYY-MM-DD.csv`
→ `triage-t2dur-YYYY-MM-DD`) ; `v4_rollback_denylist.ts` matche par **préfixe de note** (`triage-t2dur-`, `triage-andrij-`,
`statuquo-pending-andrij-`) → capture **toutes les partitions de date** (07-14, 07-15, …). Rollback total = **324 tagués**.

### Surveillance automatisée — GitHub Action `v4-weekly-sonde` (2026-07-15)

**Garde hebdomadaire** (`.github/workflows/v4-weekly-sonde.yml`, `cron: lundi 06:00 UTC` + `workflow_dispatch`).
**Choix GitHub Action vs cron serveur** : dépôt déjà sur GitHub → schedule natif + alerte native (issue via
`GITHUB_TOKEN`, aucun secret mail) + zéro infra à maintenir. TecDoc s'authentifie par **clé API** → `getVersion`
marche depuis n'importe quel runner.

**Ce que l'Action vérifie** :
1. **Sonde live** (`v4_live_sonde.py --base https://partsline.net --ref docs/statuquo_reference.json`) : 12 FP Andrij
   + 10 SB24008 + FE33826D/FM921 **absents**, FN-cap **présents**, 10 statu-quo de référence **présents**. →
   **vérification COMPORTEMENTALE de l'intégrité des overrides** (un override denylist perdu = un FP réapparaît =
   FAIL ; une allowlist perdue = un statu-quo disparaît = FAIL). PASS/FAIL par point, exit code capté.
2. **Version données TecDoc + couverture** (`v4_check_data_version.py`) : `getVersion` vs
   `docs/tecdoc_data_version_baseline.txt` → **issue « re-build requis »** si `supplierDataVersion` change ;
   couverture V4 (index meta) ≥ 4500 sinon FAIL.

**Alertes** : FAIL sonde/couverture → issue `⚠ V4 sonde FAIL` (labels `v4-sonde`,`alert`) ; changement de version →
issue `🔄 V4 re-build requis` (label `v4-rebuild`).

**Secrets requis** (Settings → Secrets → Actions) : `TECDOC_API_KEY`, `TECDOC_PROVIDER_ID`.

**⚠ Compte exact d'overrides (333/308/1)** : la BD PROD est **IP-whitelistée** (egress) → **inaccessible depuis un
runner GitHub**. Donc en CI l'intégrité des overrides est **comportementale** (sonde). Le **compte exact** =
`scripts/v4_override_counts.ts` (sémantique de PLANCHER : FAIL si denylist<333 / allowlist<308 / FM834≠1 →
détecte une PERTE ; les ajouts sont OK) — à lancer **depuis un contexte whitelisté** (machine user / console DO) :
`DATABASE_URL=<PROD> npx tsx scripts/v4_override_counts.ts`. Mettre à jour les planchers quand des overrides sont
ajoutés (ex. après récidive SB24008 : 333/308/1).

**Re-build mensuel** (déclenché par l'issue « re-build requis ») : `v4_build_index.py` (supersession
`includeReplacedByArticles/Replaces` **à intégrer** — cf. `docs/SHADOW_SUPERSESSION_2026-07-15.md`, gain marginal ~309
SKU) → `v4_gen_runtime_index.py` → `npm run v4:regression` (doit PASSER) → MAJ `docs/tecdoc_data_version_baseline.txt`.

> **Le chantier code passe en mode maintenance** : plus de développement sans besoin constaté. Les 3 leviers
> d'optimisation TecDoc sont clos (`getVersion` ✅ ; supersession = fold mensuel ; `linkageCriteria` = NO-GO,
> `docs/POC2_LINKAGE_CRITERIA_LINKED_2026-07-15.md`).

### Grand test trafic réel (177 véhicules) + verrou hors-panel — 2026-07-15

**`docs/GRAND_TEST_TRAFIC_2026-07-15.md`.** Test V3 vs V4 pondéré par le trafic réel (`/visquota` →
`VehicleLookupCache`, 177 plaques / 159 kTypes / Σ325 recherches). **⚠ Correction de prémisse** : l'énoncé disait
« V4 OFF » — **FAUX, V4 est ON en prod** (prouvé live : `SAK191S·kt10878` = GAIN V4 pur, ni allow ni deny, PRÉSENT
live → seul le moteur V4 l'affiche). **V4 ON validé sur trafic réel** : couper V4 serait un downgrade (+7 547 pondéré
de FP réapparus, −6 204 pondéré de gains linkage-confirmés). Cas spéciaux : PIAGGIO X8 (moto, servi vide = hors-scope
stock), AIXAM CITY (subType V, partiel) — flux 'P' correct.

**Verrou hors-panel appliqué** : triage T1/T2/T4 des 60 kTypes hors-panel → **818 FP prouvés** (601 T2-dur + 217
cardinalité). **816 denylistés** (`DENYLIST_TRAFIC_HORSPANEL_2026-07-15.csv`, notes `triage-t2dur-2026-07-15` +
`triage-card-2026-07-15`) ; **2 paires SA182 ambiguës** (`kt19444`, `kt122732` → 2 productId catalogue 4763/3019)
**non appliquées** (doctrine both-productId non forcée à chaud — en attente de GO). **Prod : denylist 333 → 1149**
(t2dur 924 + card 217 + andrij 8), allowlist 308, FM834 intact. **Zéro delta live** vérifié (V4 les cachait déjà) →
le verrou = protection si V4 est un jour coupé + traçabilité, pas un changement client. `v4:regression` : +10
sentinelles négatives trafic.

**806 indécidables** (`ANDRIJ_TRAFIC_HORSPANEL_2026-07-15.csv`, quasi tous Shafer) = **RÉSERVE documentée, PAS
envoyée à Andrij**. **Doctrine** : laisser Andrij tranquille → distillation par lots **après ses retours sur les
192** (`ANDRIJ_INDECIDABLE_2026-07-15`). Ne pas solliciter avant.

**Outillage** : `v4_override_counts.ts` + `v4_rollback_denylist.ts` reconnaissent désormais le préfixe
`triage-card-` (plancher denylist = 1149). Rollback total réversible par préfixe de note.

### Lot 61 COMPATIBLE (overlap OE gardé) → allowlist — 2026-07-16

**Contexte / réconciliation.** Contradiction GO-A/B tranchée (`docs/RECONCILIATION_GOAB_2026-07-16.md`) : session 1
(16 FP / 105 COMPAT) et session 2 (461 FP / 0 COMPAT) **fautaient toutes deux** — l'absence de lien direct TecDoc
n'est **jamais** une preuve d'incompatibilité (doctrine **NO_DATA≠MATCH**) ; le `searchType=10` brut fire même sur
les FP (collisions de n° court : 32263 → 52 hits). Méthode **défendable** = overlap OE **≥1 long, même
genericArticle**, avec un article génuinement lié (logique `v4_shafer_resolve.py`) → **61 paires CONFIRMÉ_COMPATIBLE**
(`docs/COMPATIBLE_GARDE_2026-07-16.csv`). **Contrôle FP validé** : 32263 (FP Andrij) → 0 OE long → correctement
exclu.

**Patch outillage** (3 fichiers, additif, diff revu avant apply) : `v4_apply_denylist.ts` (source `EQUIV_OE` → status
`compatible`, note `equivalence-oe-2026-07-16` ; re-notation SYMÉTRIQUE compatible = trace appendée) ·
`v4_override_counts.ts` (allowlist = `statuquo-` ∪ `equivalence-oe-`) · `v4_rollback_denylist.ts` (préfixe
`equivalence-oe-` + revert de suffixe gaté).

**Apply prod** (`docs/STATUQUO_COMPAT_OE_2026-07-16.csv`, preuve=EQUIV_OE ; Option A = apply puis rotation cred) :
dry-run ≡ apply = **46 inserts allowlist + 15 re-notes (trace équiv-oe appendée aux statuquo existants) + 0 conflit /
0 introuvable / 0 ambigu**. **Comptes avant → après** : allowlist **308 → 354 (+46)** · denylist **1149 inchangée** ·
FM834 **1**.

**Vérif live** : `v4_live_sonde.py` **✅ PASS** (12 FP Andrij absents · FN-cap FOE441D/DH présents · sentinelles
FE33826D/FM921 absentes · 10/10 statu-quo présents) ; échantillon **8/8 des 46 nouvellement allowlisté VISIBLES**
live (0 fantôme stock).

**Rollback** : `DATABASE_URL=<prod> npx tsx scripts/v4_rollback_denylist.ts --source=equivalence --apply` → supprime
les 46 (préfixe `equivalence-oe-`) + retire la trace des 15 (statuquo d'origine préservé). Réversible par préfixe.

**Andrij** : `ANDRIJ_v2_RELANCE_2026-07-16.xlsx` = **190 réfs** (192 − 2 entièrement prouvées compat : `32966`,
`559 1808 41`) ; 5 ambigus + `32682` (partiel) gardés & annotés « signal cardinalité contre-signalé OE ».

**Sécurité** : credential DB prod partagé en clair pour cet apply → **à roter côté console DigitalOcean**
(Option A : apply fait, rotation à faire par l'utilisateur).

### Lot fitment Cowork (collecte manuelle Shafer) → allowlist + denylist + garde sentinelle — 2026-07-16

**Source** : `SHAFER_FITMENT_COLLECTE` (saisie manuelle Cowork depuis shafer.ua) → `docs/SHAFER_FITMENT_COLLECTE.xlsx`
(486 réfs ; 89 au format OE propre `MARQUE:numéro`, 35 en cross-codes RU, 362 vides). Pipeline `v4_shafer_resolve.py`
(overlap OE **même-genericArticle** + sémantique via **marques OE** + T2 dims). **⚠ NO_DATA≠MATCH inversé** : la
complétude dépend d'une saisie humaine → les FP « sémantique seule » (marque hors OE) sont MOYEN = **jamais apply auto**.

**GO1 — parser cross-codes RU** : format `Кросс-коды\\nMARQUE_PIÈCE\\nnuméro` → numéros bruts (marques = pièces, pas
véhicules → sémantique sur le TITRE). Re-run 35 réfs / 55 paires. **Lot combiné (89+35 = 229 paires)** :
**71 CONFIRMÉ_COMPATIBLE · 52 CONFIRMÉ_FP (2 FORT dims + 50 MOYEN sémantique) · 106 indécidable**.

**GO2 — allowlist** (`docs/ALLOWLIST_COWORK_2026-07-16.csv`, note `equivalence-oe-cowork-2026-07-16`, source EQUIV_OE_COWORK) :
dry-run 51 inserts + 20 re-notes / 0 conflit → apply. **Net après retrait FE33826D (cf. incident) = 67 paires** ;
allowlist **354 → 400** (47 inserts nets + 20 re-notes, −1 flip SA306). denylist inchangée à ce stade, FM834=1.

**GO3 — denylist des 2 FP FORT (dims T2, indépendants de la saisie)** :
- `SA306·kt122732` (Ford Kuga II) : denylist propre, note `triage-t2dur-cowork-2026-07-16` (height 21 ∉ [36-210]).
- `SA306·kt106279` (Volvo V40) : **FLIP explicite** — conflit détecté (déjà `compatible / statuquo-pending-andrij-2026-07-14`).
  Ancien override **supprimé** (valeur : `compatible / statuquo-pending-andrij-2026-07-14`, origine 2026-07-14) → posé
  `incompatible` note `triage-t2dur-cowork-2026-07-16 (flip depuis statuquo — preuve T2 dure: height 21mm ∉ [36-64mm])`.
  Motif du renversement : preuve dimensionnelle physique (indépendante de la complétude de collecte).
- denylist **1149 → 1151**. Cross-check : **1 seul** conflit statuquo-vs-T2-FORT (SA306·kt106279), aucun autre.

**🚨 Incident FE33826D (talon d'Achille overlap OE) + correctif structurel** : l'overlap OE (24-34 OEM Renault partagés
`1640000Q1G`…) a produit un **FAUX-compatible « fort »** sur **FE33826D** (sentinelle FP, déjà tranchée FP par Andrij
— Mégane, liste initiale des 12). Allowlisté par erreur → **sonde post-flip FAIL** (FE33826D visible sur 4 kTypes Renault
`5855/29956/31536/117855`). Retrait des 4 inserts cowork → **sonde ✅ PASS**, allowlist **404 → 400**. Cross-check :
seul FE33826D avait fui (aucune autre sentinelle/FP dans les 71). **FE33826D exclu définitivement de toute ré-allowlist
automatique — le verdict Andrij prime sur tout signal OE-overlap, même fort.**

**Correctif permanent (doctrine, au même titre que NO_DATA≠MATCH)** : `v4_shafer_resolve.py` a désormais une **GARDE
SENTINELLE** — avant tout `CONFIRMÉ_COMPATIBLE`, la réf est testée contre une **liste figée** (`SENTINELS`, 557 réfs :
FE33826D, FM921, les 12 Andrij, SB24008, sentinelles trafic + **toutes les réfs des `docs/DENYLIST_*.csv`**). Si match →
verdict forcé **`EXCLU_SENTINELLE`**, jamais compatible, quel que soit le score d'overlap. Un verdict humain/garde-fou
incompatible prime toujours sur un signal statistique.

**FP MOYEN (50) NON appliqués** → `docs/ANDRIJ_CANDIDATS_FP_SHAFER_2026-07-16.csv` (échantillon 10 réfs distinctes,
6 catégories, mention « signal dépendant de la complétude de la collecte manuelle → valider Andrij »).

**Rollback** : allowlist cowork → `--source=equivalence` (préfixe `equivalence-oe-`) ; denylist cowork → `--source=t2dur`
(préfixe `triage-t2dur-`, capture aussi `-cowork-`).

**Suite — lot fitment positions 60-100 (collecte enrichie) — 2026-07-16** : 39 réfs / 71 paires (11 OE propre + 28
cross-codes RU) → **37 COMPATIBLE + 4 FP MOYEN + 15 EXCLU_SENTINELLE (garde OK, 0 slip) + 15 indécidable**. Allowlist
des 37 (`docs/ALLOWLIST_COWORK_60_100_2026-07-16.csv`, note `equivalence-oe-cowork-2026-07-16`) : 18 inserts + 13 re-notes,
0 conflit → **allowlist 400 → 418**, denylist 1151, FM834=1, sonde **✅ PASS**. 4 FP MOYEN → échantillon Andrij (14 total).
**Zone grise : 1081 → 901 couples** (180 résolus : 163 compatibles + 15 FP-sentinelle + 2 FP-dur). Fichier Andrij
régénéré `docs/ANDRIJ_ZONE_GRISE_2026-07-16.xlsx` (901 couples restants : 49 FP-candidat + 115 indécidable + 737 non
encore traité = fiches fitment à remplir).

### ⚠ Périmètre des DEUX fichiers Andrij (à ne pas confondre) — 2026-07-16

| Fichier | Couples | Périmètre | Usage |
|---|--:|---|---|
| `docs/ANDRIJ_ZONE_GRISE_2026-07-16.xlsx` | **901** | zone grise **COMPLÈTE** = **481 Shafer + 420 non-Shafer** | **suivi INTERNE** de tout le gris résiduel |
| `docs/ANDRIJ_NON_SHAFER_2026-07-16.xlsx` | **433** | **non-Shafer UNIQUEMENT** (0 Shafer) = 420 non-Shafer + 13 ambigus | **fichier à ENVOYER à Andrij** |

**Relation exacte** : `NON_SHAFER` **n'est PAS** un sous-ensemble de `ZONE_GRISE`. Ils partagent 420 couples non-Shafer ;
`NON_SHAFER` garde **13 ambigus en plus** (INA/SKF sur-déclarés — allowlistés mais à confirmer) que `ZONE_GRISE` avait
exclus comme « résolus compatibles ». `ZONE_GRISE` contient **en plus** les **481 couples Shafer**.

**À ENVOYER À ANDRIJ MAINTENANT = `ANDRIJ_NON_SHAFER_2026-07-16.xlsx` (433).** Raison : **les Shafer sont dans le
fichier de collecte séparé** géré par l'utilisateur (shafer.ua) → Andrij ne doit PAS recevoir de Shafer ici. Le
`ZONE_GRISE` (901, avec Shafer) reste l'image interne complète, **pas pour Andrij tel quel**.

### ⛔ DOCTRINE — leviers d'identité/référence inopérants sur le gris multi-plateforme — 2026-07-16

Au même titre que **NO_DATA≠MATCH** et la **GARDE SENTINELLE** (invariants §6) :

> **Les leviers d'identité/référence (`referenceTypeKey`, supersession `includeReplacedBy`/`includeReplaces`) sont
> structurellement INOPÉRANTS sur le gris multi-plateforme — ils décrivent l'identité de la PIÈCE, jamais le fitment
> pièce↔VÉHICULE. Seuls le LINKAGE TecDoc DIRECT et l'ORACLE humain (Andrij) tranchent ce résidu. Ne pas ré-évaluer
> un nouveau levier TecDoc de cette famille sans un mécanisme d'usage réellement DIFFÉRENT (pas juste un nouveau
> champ).**

Preuves (POC READ-ONLY, 2026-07-16) : `referenceTypeKey` → **0 bascule** sur INA (meilleur candidat, couverture
≥50 %), cf. `docs/POC_INA_REFERENCETYPEKEY_2026-07-16.md` ; supersession → **0 bascule** sur 305 paires non-Shafer
(seules 6/117 réfs ont une chaîne, aucune linkée au kType gris), cf. `docs/POC_SUPERSESSION_NONSHAFER_2026-07-16.md`.
Même raison de fond dans les deux cas : la supersession/interchangeabilité **préserve** l'ensemble d'applicabilité —
elle ne crée pas de nouveau linkage véhicule. Cross-checks sentinelle **propres** (0 FP soutenu). La réduction du gris
non-Shafer résiduel passe désormais par **Andrij**, pas par un champ TecDoc.

### FOE441D·kt106266 — FN-cap calibré TP → FP confirmé Andrij — 2026-07-16

**Motif** : verdict Andrij **direct** sur cette paire (« FOE це масляний фільтр, **Не підходить** ») — réponse
répondant uniquement à cette question précise. **Ce n'est PAS une erreur de catégorisation** : FOE441D est en base
`filtres-huiles` (categoryId 39), et **les 201 réfs FOE sont TOUTES filtres-huiles** (100 %, aucun outlier) — Andrij
confirme « huile », notre classement est correct. C'est un **FP de fitment** sur kt106266.

**Ampleur catégorisation** : **0 réf FOE mal classée** (vérifié en base). Rien à corriger côté catégorie.

**Actions** (2026-07-16, GO utilisateur) :
- Retiré des **FN-cap** dans `v4_fixtures_assert.py` / `v4_live_sonde.py` / `v4_qa_probe.py` (uniquement ce couple ;
  FOE441DH et FOE441D sur d'autres véhicules **intacts**). CALIB `v4_triage.py` retirée (verdict oracle non dérivable
  du triage, qui calcule TP car linkage génuine). Contrôle `v4_andrij_calibrated.py` « так » → « ні ».
- Converti en **sentinelle NÉGATIVE** dans `v4_fixtures_assert.py` (« V4 le montre → neutralisé par denylist »).
- Vérité terrain : `docs/DENYLIST_ANDRIJ_2026-07-16.csv` (note `triage-andrij-2026-07-16`, source ANDRIJ).
- `npm run v4:regression` → **✅ PASS** (FOE441DH conservé présent, FOE441D neutralisé, couverture OK).
- Dépendance implicite vérifiée : **aucune allowlist** ne force FOE441D·kt106266 visible ; **aucun override prod**
  préexistant (dry-run : insert 1, 0 conflit). Il n'était visible que par **linkage V4 génuine**.
- **Dry-run OK** (prod, insert 1 / 0 conflit / 0 ambigu).
- **APPLIQUÉ EN PROD 2026-07-17** (GO utilisateur) : `v4_apply_denylist.ts docs/DENYLIST_ANDRIJ_2026-07-16.csv --apply`
  → insert 1 override incompatible. **Sonde live post-apply : FOE441D·kt106266 ABSENT ✓** (filtres-huiles kt106266),
  FOE441DH toujours présent ✓, effet chirurgical (kt101110/kt31536 inchangés). Prod overrides denylist 1201 → **1202**.

### Collecte Shafer COMPLÈTE (positions 1-487) → applies — 2026-07-18

**Source de vérité = `SHAFER_FITMENT_COLLECTE.numbers`** (7 colonnes, sans « Statut » ; l'ancien `.xlsx` 8-col était
une export figée périmée → re-synchronisé depuis le `.numbers`). **Toujours lire le `.numbers`.** Résolution complète
(`v4_shafer_resolve_{1_230,231_363,364_487}.py`, garde sentinelle) : **479 paires** → 103 COMPATIBLE + 71 FP +
178 indécidable + 127 sentinelle.

**Appliqué en prod (GO utilisateur, sonde OK)** : `DENYLIST_T2DUR_2026-07-18.csv` (**41 FP** : 40 « marque hors
applications OE » MOYEN + 1 T2-dur FORT) + `ALLOWLIST_EQUIV_OE_2026-07-18.csv` (**10 COMPATIBLE** overlap-OE + sém.).
Dry-run insert 51 / 0 conflit. **Sonde live : 6/6 FP ABSENTS ✓ · 8/10 compat PRÉSENTS** (2 compat = stock=0 → cachés
par le filtre stock malgré l'allowlist, s'afficheront quand Andrij les stocke ; override bien posé). Overrides prod
≈ 1622 → **1673** (denylist ≈ 1243 / allowlist ≈ 429).

**Fichier Andrij DÉFINITIF** `docs/ANDRIJ_ZONE_GRISE_FINALE_2026-07-18.xlsx` = **557 paires** (356 non-Shafer +
201 Shafer indécidables/non-enrichis). Collecte close (ce qui n'est pas rempli = introuvable Shafer) → ce reliquat
est le **plancher définitif** du gris : ni TecDoc ni collecte ne le tranchent, seul l'oracle Andrij reste.

### Q5 — inférence FORT par linkageCriteria du set lié (validé Patrik) → chemin Andrij-first — 2026-07-20

**Origine.** Question de fond posée à Patrik (levier de précision n°5 sur le volet 2 · Cross-Reference Resolution) :
le `linkageCriteria` **mandatory** du set DÉJÀ lié à un véhicule (ex. *Côté d'assemblage*) peut-il servir de preuve
d'applicabilité pour une pièce **non liée en direct** ? **Réponse Patrik : OUI** — linkageCriteria mandatory du set lié
+ **même genericArticleId** + articleCriteria concordants = preuve d'applicabilité valide. (Q1 restait NON : generic+OE
seuls ≠ fiable ; Q5 ajoute la **position mandatory** + set riche → verrou.)

**POC `scripts/v4_poc_q5.py` (READ-ONLY).** Sur les paires grises des catégories position-discriminées (bras,
roulement, direction), Q5 confirme COMPATIBLE SSI **(1)** overlap OE long (≥8 car.) **(2)** genericArticleId de la pièce
∈ generics du set lié **riche (≥10 même-generic)** **(3)** *Côté d'assemblage* de la pièce == mandatory du set lié.
Cross-check **sentinelle obligatoire** (FE33826D/FM921 + denylist + Andrij) : **0 slip**.

**Calibration corrigée (bug majeur).** Premier run : `piece()` cherchait la réf en `searchType=0` exact SANS
`dataSupplierIds` → renvoyait 3 marques (AUGER/FARCOM/FEBI), prenait `[0]`=AUGER (mauvaise marque, côté vide) →
overlap=0 partout. **Fix** : `own_did(ref)` (provenance `own` du `sku_legacy_index`) → `dataSupplierIds=[did]` pour
cibler NOTRE marque. Re-run : FEBI 107886/Kuga → COMPATIBLE_Q5 (overlap=4, AVG). La leçon = **toujours cibler le
dataSupplier** sinon `[0]` = autre marque, données fausses.

**Résultat POC.** 269 paires testées → **50 bascules INDÉCIDABLE→COMPATIBLE_Q5**, 0 slip sentinelle. Split par seuil
d'overlap :
- **36 FORT (overlap ≥2, 17 réfs)** → envoyées à Andrij pour validation. Fichier `docs/ANDRIJ_Q5_VALIDATION_2026-07-20.{xlsx,csv,md}`
  (réf, marque, véhicule, kType, catégorie, colonne *так/ні*, note). Marques : Stellox, FEBI, Mertz, Delphi, Lemförder, Meyle.
- **14 FAIBLE (overlap =1, 7 réfs)** → **REJETÉES du mécanisme Q5** : 1 seul OE partagé = risque de pattern
  **multi-fit** (OE générique partagé par de nombreuses pièces). Conservées en INDÉCIDABLE standard, **non envoyées**.

**Intégration `scripts/v4_shafer_resolve.py`.** Q5 ajouté comme **niveau de preuve FORT** (helpers `_q5_piece_position`,
`_q5_vehicle_mandatory`, `q5_proof` portés du POC ; branche `(g)` dans `resolve_pair`). Un `TOUJOURS_INDÉCIDABLE`
devient `CONFIRMÉ_COMPATIBLE` niveau **« FORT (Q5 — inférence critères TecAlliance, attend validation Andrij) »** SSI
overlap ≥2 + generic riche + position mandatory concordante ET sem ≠ MISMATCH. **Jamais** en remplacement de la garde
sentinelle (court-circuit en tête de `resolve_pair`, prioritaire). Doctrine inscrite en tête du module (au même titre
que `NO_DATA≠MATCH`).

> **DOCTRINE Q5** : inférence haute-confiance sanctionnée par TecAlliance (linkageCriteria mandatory du set lié + même
> genericArticleId + overlap OE ≥2), **pas un linkage direct** — reste soumis à la garde sentinelle et à validation
> Andrij avant le **premier apply**. Seuil overlap **≥2** (1-OE = multi-fit, rejeté).

**Statut = ANDRIJ-FIRST, AUCUN apply prod.** Rien n'est appliqué tant qu'Andrij n'a pas rendu les verdicts sur les 17.
Au retour : dry-run allowlist des **confirmées uniquement** (note `equivalence-criteria-q5-confirme-andrij`) + GO
utilisateur explicite + sonde post-apply. Les « ні » → sentinelles négatives (Q5 ne les rejoue jamais).

### FP « granularité freinage » — multi-variante disque (≠ bug matching) — 2026-07-20

**Signal Andrij** : « FP presque sur chaque véhicule » en plaquettes (ex. Proace kt139230, Q8 kt132151, Evoque kt115150).
Diagnostic READ-ONLY (jointure inverse V4 + critères TecDoc, 3 véhicules à vérité terrain) :

- **Canal des FP = lien TecDoc DIRECT (P), pas le pont Shafer ni le moteur.** Mesure : sur l'Evoque, 7/8 plaquettes
  affichées sont **liées P par TecDoc** (M=0 partout) ; sur le Q8 le « FP » P85154 est lié P (le correct 2230701 vient du pont).
  Donc ce **ne sont pas des erreurs de notre matching** : c'est TecDoc qui lie **plusieurs variantes de freinage** au même kType.
- **Cause = granularité du kType.** Un kType regroupe 2-3 Ø disque par essieu (options/finitions). Chaque lien porte le
  critère `pour diamètre du disque de frein [mm]` (+ `Dimension de la jante`, `N° châssis VIN`), **que notre matching
  n'applique pas** → on montre toutes les variantes. **86 %** des véhicules (12/14 échantillon) ont ≥2 Ø/essieu.
- **Le VIN ne peut PAS trancher** : `getVehiclesByVIN` (lib/tecdoc.ts) renvoie seulement le kType (et 3-8 candidats),
  **0 champ frein/disque/équipement**. → **aucun filtre automatique possible** ; le disque réel n'est nulle part.
- **POC filtre `essieu + dimension`** (vérité terrain Andrij) : **6/7 FP retirés, 0 FN**, 1 résiduel (dims identiques,
  disque différent → 7363.2 vs 7326.2 ; nécessite le critère Ø disque).

**DOCTRINE (nouvelle famille de FP, à ne pas confondre) :**
| Famille | Source | Fix |
|---|---|---|
| FP pont Shafer | notre niveau 2 (équivalence) | denylist / Q5 / gate |
| **FP granularité freinage** | **TecDoc niveau 1 (P) + critères de lien non appliqués** | **filtre utilisateur (Ø disque/taille)** |
| Trou catalogue | pas de donnée TecDoc | oracle Andrij |

> **« show-all » = SANS FN.** La bonne pièce est toujours présente ; masquer en aveugle créerait des FN (pire). Le
> remède n'est donc **pas** une denylist ni une correction moteur, mais un **filtre initié par l'utilisateur** (chips
> « essieu + Ø disque / taille », auto-générés depuis les critères de lien). Cf. spec
> `docs/SPEC_FILTRE_DISQUE_FREINAGE_2026-07-20.md`. Chantier **produit/UI** séparé, n'invalide ni Q5 ni V4 ni le pont.

### PERF — cache persistant V4 (fin du cold 12-15 s à chaque restart) — 2026-07-20

**Cause racine mesurée sur la vraie prod** (`partsline.net`, appels par kType) : **cold 12-15 s** (1er hit) vs
**warm <1 s** (répétition). Tout l'écart = la jointure-inverse TecDoc (~128 appels × 0,44 s), mise en cache
**MÉMOIRE seule** (`memLinked`, v4.ts) → vidée à chaque redémarrage / instance / auto-scaling DigitalOcean → Andrij
retombe sans cesse sur les 12-15 s. Le cache V3 avait déjà une persistance DB ; le **moteur V4 actif ne l'avait pas**.

**Fix (`425d7ab`, poussé, NON déployé)** : `getLinkedLegacyIds` construit l'ensemble lié UNE fois sur l'univers
COMPLET des candidats (candidat-indépendant → stable) puis le **persiste dans `TecdocLinkedSetCache`** (clé
`v4|kType|version`). Repeat (toute instance, après restart) = lecture DB → **<1 s**. Coalescing inflight, build
chunké+pool 8, fail-open DB. **Matching INCHANGÉ** : `full ∩ candidats == reverse-join(candidats)` — validé **0 écart**
(kt115150=234, kt55508=622). ⚠ **`forward-full` ÉCARTÉ** (validé : FN massifs 58-446 → aurait caché des compatibles ;
ne jamais rejouer). ⚠ **À DÉPLOYER** (merge→main / redeploy DO) pour que la prod en bénéficie.

### FP « largeur Shafer » (identité pure-cross sur-large) + gate géométrique — 2026-07-20

**SB23746** (plaquette Shafer) s'affichait sur la Proace (kt139230) et **305 véhicules** : identité **100 % cross-réf**
(53 jumeaux, 0 identité propre) ; **14 jumeaux errants** de géométrie ≠ 156×75 (ex. DELPHI LX0439 → 505 véhicules) le
tirent sur des véhicules où il ne va pas. `fp_only` = 305 kTypes atteints SEULEMENT par errants (0 TP) ; 213 kTypes via
jumeaux cohérents = TP gardés. **Stopgap denylist appliqué prod** (`8e703ff`, `DENYLIST_SB23746_GEOM_2026-07-20.csv`,
305 kTypes, override 1672→1977, vérifié absent kt139230/1769/10691, **0 FN par construction**).

**Gate géométrique (fix racine tenté, ÉCARTÉ mid-cycle)** : garder le cluster de dimension dominant/own par réf, retirer
les outliers. Dry-run : 178 réfs / 550 jumeaux dimensionnés retirables (famille). **MAIS limite de fond** : les pires
jumeaux errants (LX0439…) **n'ont AUCUNE dimension dans TecDoc** (même après enrichissement par réf, 6161/7688) → gate
FN-safe ne peut pas les juger → ils échappent (SB23746 : seulement 53→51). **Conclusion** : le gate ne règle que les
errants DIMENSIONNÉS, pas les no-dims (souvent les pires) → **fix partiel, pas déployé** (risque cœur matching + partiel).
Doctrine : **no-dims errants = denylist** (mécanisme fiable) ; gate géométrique = option future à **replier dans le build
mensuel** (`v4_build_index.py`, endroit sûr) avec validation 0-FN, PAS un patch d'index runtime. Outil local
`scripts/v4_geometry_gate.py`.
