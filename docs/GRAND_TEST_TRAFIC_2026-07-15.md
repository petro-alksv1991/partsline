# GRAND TEST TRAFIC RÉEL — V4 (flag ON, actuel) vs V3, pondéré par le trafic — 2026-07-15

**READ-ONLY intégral** : zéro écriture DB, zéro override, zéro Git.

> **⚠ CORRECTION DE PRÉMISSE (2026-07-15)** : l'énoncé initial indiquait « `MATCHING_V4` vient d'être mis OFF ».
> **C'est FAUX — `MATCHING_V4` est ON en prod** (confirmé par le propriétaire + **preuve live** : `SAK191S·kt10878`
> = un GAIN V4 pur `v4_pair` — V3 le cache, aucun override ne le force — est **PRÉSENT live**, donc seul le moteur V4
> peut l'afficher). Le présent rapport est **re-cadré** en conséquence : **la prod actuelle = (d) V4 + overrides** ;
> **(c) V3 + overrides est le contrefactuel « si on éteignait V4 »**. Les **données/chiffres sont inchangés** (le
> shadow calcule V3 et V4 des deux côtés) ; seule l'**interprétation de quel côté est l'actuel** s'inverse.

Overrides (**denylist 333 / allowlist 308 / FM834**) **actifs**. Ce test mesure ce que **couper V4** coûterait
(retour à V3), pondéré par le trafic réel.

**Méthode** : véhicules réels extraits de `/visquota` (table `VehicleLookupCache`). Shadow (méthode panel,
`v4_shadow.ts`, flags prod `V2/V3/ENGINE_STRICT/BRIDGE_SHAFER_ONLY` on, `V4:off`) sur les **99 kTypes du panel
(baseline 2026-07-13)** + **60 kTypes hors-panel** (calcul frais). Stock = `/tmp/allstock.tsv` (2026-07-11).
⚠ Le shadow hors-panel a tourné **sans cache DB persistant** (READ-ONLY : brancher le cache prod = un upsert =
écriture DB, interdit) → build direct, résultats valides. Overrides appliqués analytiquement (modèle exact via diffs).

---

## VOLET 0 — Extraction

`docs/TRAFIC_VEHICULES_2026-07-15.csv` (plaque, marque, modele, recherches, ktype, derniere_date).

| Métrique | Valeur |
|---|--:|
| **Entrées récupérées** | **177** (≥ 170 → pas d'ABORT) |
| Véhicules uniques (plaques) | 177 |
| **kTypes uniques** | **159** |
| Σ recherches (lookups) | 325 |

**Contrôles de cohérence** : FA067BG→119852 ✓ · DS914AA→106266 ✓ · EA063ZY→117855 ✓ · DG503JB→101110 ✓ ·
BV776KW→10878 ✓ · DY581ZR→34725 ✓ (**6/6**).

Concentration du trafic : 12 plaques cumulent la majorité des recherches (BV776KW=13, AD591BQ=10, EM561AQ=9,
DS914AA=9, BR364XK=8, EA063ZY=7…). **Toutes ces plaques à fort trafic sont DANS le panel** → la décision est
dominée par des kTypes déjà mesurés à la baseline.

---

## VOLET 1 — Différentiel par véhicule × catégorie (pondéré recherches)

Pour chaque kType × catégorie : **(a) V3**, **(b) V4 brut**, **(c) V3+overrides = contrefactuel « V4 OFF »**,
**(d) V4+overrides = PROD ACTUELLE (V4 ON)**. Modèle exact : `c = V3 − (deny∩PERTE) + (allow∩GAIN)` ;
`d = V4 − (deny∩GAIN) + (allow∩PERTE)`. Impact business = Σ(occurrence × recherches).

### Totaux (159 kTypes)
| | brut | **pondéré recherches** |
|---|--:|--:|
| **(a) V3** | 11 420 | **24 545** |
| **(b) V4 brut** | 10 080 | **20 871** |
| **(c) contrefactuel V4 OFF (V3+ovr)** | 11 097 | **23 250** |
| **(d) PROD ACTUELLE V4 ON (V4+ovr)** | 10 379 | **21 907** |

> **Aujourd'hui (V4 ON) le client voit 21 907 pièces pondérées.** Couper V4 (retour V3) en montrerait **23 250**
> (**+1 343 pondéré**, ≈ +6 %) — le solde de la **ré-apparition de FP** (que V4 cache actuellement) moins la
> **perte des gains** (que V4 expose actuellement).

### Top catégories (pondéré · V3·w / V4·w / OFF·w / ON·w)
| Catégorie | V3·w | V4·w | OFF·w (contref.) | **ON·w (actuel)** |
|---|--:|--:|--:|--:|
| plaquettes-de-frein | 3381 | 3474 | 3062 | **3509** |
| filtres-air | 3007 | 1914 | 2796 | **2137** |
| filtre-d-habitacle | 2483 | 2263 | 2238 | **2277** |
| filtres-huiles | 1952 | 2099 | 1880 | **2171** |
| roulement-de-roue-et-moyeu | 2576 | 1392 | 2284 | **1521** |
| filtres-carburant | 1448 | 1664 | 1405 | **1712** |
| bras-de-suspension | 1239 | 479 | 1231 | **566** |
| courroie-de-distribution | 917 | 254 | 895 | **429** |

→ **filtres-air, roulements, bras-de-suspension, courroie-distribution** = catégories où **couper V4 (contrefactuel
OFF) sur-afficherait massivement** (largeur Shafer/OE-partagé que V4 filtre actuellement) ; **plaquettes,
filtres-huiles/carburant, joints-rotule** = **V4 récupère des gains** (colonne ON·w > OFF·w). Table complète :
`scripts/traffic_analysis.py`.

---

## VOLET 2 — Extension du triage aux véhicules HORS panel

**60 kTypes hors panel** (Σ 113/325 lookups). Leurs PERTES V4 ne sont couvertes **ni par denylist ni par
allowlist**. Triage T1/T2/T4 complet, **mêmes règles que les 740** (Shafer jamais TP auto · NO_DATA ≠ MATCH ·
calibration intacte).

**1 654 paires (sku,kType) non couvertes / 786 SKU** → distribution :
| Verdict | n | Détail |
|---|--:|---|
| **FP_PROUVÉ** | **818** | 601 T2-dur (dimension) + 217 cardinalité |
| **INDÉCIDABLE** | **806** | 410 SKU, dont **403 Shafer** (dimension MATCH → jamais TP auto) |
| **TP_PROBABLE** | **30** | non-Shafer, T2 MATCH + OE STRONG |

**FP prouvés par catégorie** : plaquettes 146 · roulements 140 · filtres-air 122 · filtre-habitacle 107 ·
filtres-carburant 57 · bras-suspension 56 · courroie-distribution 52 · filtres-huiles 44…

**Livrables (dry-run, AUCUN apply)** :
- `docs/DENYLIST_TRAFIC_HORSPANEL_2026-07-15.csv` — **818 nouveaux FP prouvés** (candidats denylist, attendent GO).
- `docs/ANDRIJ_TRAFIC_HORSPANEL_2026-07-15.csv` — **806 indécidables** (candidats extension du fichier Andrij ;
  quasi tous Shafer → arbitrage terrain requis).

> Les 818 FP prouvés hors-panel **ne sont PAS denylistés** → **avec V4 ON (actuel), V4 les cache DÉJÀ** (ce sont
> des PERTES V4) : **ils ne sont donc PAS un problème live aujourd'hui**. Ils ne réapparaîtraient que si on coupait
> V4. La denylist correspondante = **verrou** (protège si V4 est un jour coupé + trace la preuve), pas une urgence.

---

## VOLET 3 — Anomalies

### 3a. Catégories que **couper V4 viderait** (c=0 en contrefactuel OFF alors que V4 ON les remplit) — **321 combos**
Combos où V3+overrides afficherait **0** mais V4 (ACTUEL) montre ≥1 pièce. Autrement dit : **ces catégories sont
remplies aujourd'hui grâce à V4** et deviendraient **vides si on coupait V4**. Top pondéré :
| Véhicule | kType | Catégorie | V4 (actuel) remplit |
|---|---|---|--:|
| BV776KW CITROËN DS5 (w13) | 10878 | kit-réparation-étrier | 4 |
| AK066KV (w4) | 16882 | joints-rotule | 12 |
| BS717AN (w1) | 34931 | plaquettes-de-frein | 14 |
| CX206PJ (w2) | 19844 | joints-rotule | 11 |
| DG341TH (w6) | 10929 | filtres-carburant | 5 |
> Dominé par **joints-rotule** (V4 récupère un canal que V3 rate) + plaquettes/filtres. **Bénéfice ACTUEL de V4 ON**
> (ces combos sont servis) ; **risque en cas de coupure** (ils seraient vidés au client).

### 3b. Top-20 véhicules — divergence V3/V4 pondérée
| Plaque · modèle | kType | divergence·w |
|---|---|--:|
| BR364XK VW TOURAN | 55508 | **790** |
| DY581ZT VW GOLF VII | 59067 | 448 |
| BV776KW CITROËN DS5 | 10878 | 442 |
| DJ105FD AUDI Q7 | 10442 | 252 |
| AZ624RJ VW TOUAREG | 33307 | 252 |
| AD591BQ AUDI A4 B8 | 26848 | 250 |
| AK066KV | 16882 | 240 |
| DG341TH VW TIGUAN | 10929 | 234 |
| EM561AQ PORSCHE CAYENNE | 2481 | 198 |
| DG503JB FORD TRANSIT | 101110 | 198 |
(suite : CA177WY, FC609HV, AB652SE, DS914AA, GG756XQ, CE170AX, AP903CN, CX206PJ, EN227NL, DG007YC)

### 3c. Calibration LIVE (8 véhicules, prod réelle) + **preuve de l'état du flag**
**Preuve que V4 est ON** (sentinelles live, indépendantes du stock quand présentes) :
- **GAIN** `SAK191S·kt10878` (filtre-habitacle, `v4_pair`, V3 cache, **ni allow ni deny**) = **PRÉSENT live** →
  seul le moteur V4 peut l'afficher ⇒ **V4 ON**.
- Les **5 FP/PERTE non-denylistées** testées (100468/SX2831/SX3502M·kt55508 filtres-air, 5702339SX·kt59067,
  530065030·kt55508) = **toutes ABSENTES live** → cohérent avec **V4 qui les cache** (sous V3/OFF, elles seraient
  visibles si en stock).

La règle **live ≤ shadow-d (V4+ovr)** (écart = filtre stock) tient (ex. MEGANE filtres-air : live 6 vs shadow-d 17 ;
Q7 plaquettes : live 2 vs shadow-d 4). Quelques **écarts positifs légers** (live > shadow de +1 à +7, filtres-huiles ;
max PEUGEOT 306 live 12 vs 15) → **fraîcheur stock** (`allstock.tsv` 11-07) + **nodeId dynamique live** ; **pas une
divergence de logique**. (Le comptage brut c/d ne discrimine pas le flag — c≈d après filtre stock ; **ce sont les
sentinelles GAIN/PERTE ci-dessus qui tranchent**.)

### 3d. Cas spéciaux — flux 'P'
| Véhicule | kType | subType | TecDoc (P) | LIVE app |
|---|---|---|--:|---|
| **PIAGGIO X8 125** | 105287 | **B (moto)** | 652 articles · 147 nœuds | **0 partout** (silencieusement vide) |
| **AIXAM CITY 0.5** | 132955 | **V (VP)** | 293 articles · 99 nœuds | filtres-huiles=6, reste 0 (partiel) |
> Les deux **résolvent correctement sous 'P'** (kType valide, articles TecDoc présents). **PIAGGIO** (scooter) est
> **servi vide** car notre stock est **auto (pas moto)** — pas un bug matching, un **hors-scope catalogue**.
> **AIXAM** (quadricycle classé VP par TecDoc) est **partiellement servi** là où notre stock recoupe (6 filtres à
> huile). Aucun n'est un échec du flux 'P' ; l'absence = **couverture stock**, pas résolution.

---

## VOLET 4 — Ce que V4 ON (actuel) apporte, et ce que le couper coûterait (pondéré trafic)

Overrides (333/308/1) **actifs dans les deux états** → le delta vient **uniquement du moteur V3 vs V4**. **V4 est
ON aujourd'hui** ; la question n'est donc **pas** « rallumer » mais **« que se passe-t-il si on coupe V4 »**.

| Effet de **couper V4** (retour V3+overrides) | occurrences | **pondéré recherches** |
|---|--:|--:|
| **EN PLUS** (FP/suspects que V4 cache actuellement → réapparaîtraient) | 3 869 | **+7 547** |
| **EN MOINS** (gains V4 linkage-confirmés actuels → disparaîtraient) | 3 151 | **−6 204** |

**Lecture (V4 ON = état actuel)** :
- **V4 protège actuellement le client de ~7 547 pondéré de suspects.** Nature (mesurée sur le hors-panel) :
  **~½ FP prouvés** (818/1 654 = 49 % ; 601 T2-dur + 217 cardinalité), **~½ indécidables** (quasi tous Shafer,
  dimension MATCH), **~2 % TP**. Couper V4 les **ré-afficherait** (majoritairement du FP/incertain).
- **V4 expose actuellement ~6 204 pondéré de gains linkage-confirmés** (identité pair-based) — dont une part sur
  les véhicules à fort trafic. Couper V4 les **retirerait**.

### 5 combos que V4 CACHE actuellement (réapparaîtraient si coupé)
| Véhicule | kType · catégorie | ×FP | exemples (cachés par V4) |
|---|---|--:|---|
| BR364XK VW TOURAN (w10) | 55508 · filtres-air | 18 | 100468, SX2831, SX3502M |
| BR364XK VW TOURAN (w10) | 55508 · roulements | 12 | SH154.55K, SH154.13K |
| DY581ZT VW GOLF VII (w8) | 59067 · bras-suspension | 13 | 5702339SX, 5703542SX |
| BR364XK VW TOURAN (w10) | 55508 · courroie-distribution | 9 | 530065030, 559 1808 41 |
| BR364XK VW TOURAN (w10) | 55508 · plaquettes | 8 | 2355402, 2433301 |

### 5 combos que V4 EXPOSE actuellement (disparaîtraient si coupé)
| Véhicule | kType · catégorie | ×gains | exemples (montrés par V4) |
|---|---|--:|---|
| BR364XK VW TOURAN (w10) | 55508 · joints-rotule | 10 | SM6774PRO, 840115510 |
| DG503JB FORD TRANSIT (w9) | 101110 · plaquettes | 11 | SB24660, SB24563, SB29217 |
| BV776KW CITROËN DS5 (w13) | 10878 · plaquettes | 7 | SB21190, SB24538 |
| BV776KW CITROËN DS5 (w13) | 10878 · filtre-habitacle | 7 | SAK191S, 715635, 108306 |
| DY581ZT VW GOLF VII (w8) | 59067 · plaquettes | 10 | GDB1658, GDB1386 |

### Base de décision (aucune recommandation appliquée)
> **État actuel (V4 ON) = le meilleur des deux** sur ce panel trafic : il **cache ~7 547 pondéré de suspects**
> (½ FP prouvés / ½ Shafer-incertains — sur-affichage filtres-air/roulements/bras/courroie) **et expose 6 204
> pondéré de gains linkage-confirmés** (plaquettes/joints-rotule/filtre-habitacle, sur véhicules à fort trafic
> BR364XK w10, DG503JB w9, BV776KW w13). **Couper V4 serait un downgrade** (+FP, −gains).
>
> **Reste à trancher (ton GO)** : les **818 FP hors-panel prouvés** sont déjà cachés par V4 ON mais **non
> denylistés** → si tu veux un **verrou** (au cas où V4 serait un jour coupé, + traçabilité), applique
> `DENYLIST_TRAFIC_HORSPANEL` (dry-run prêt). Et les **806 indécidables** (quasi tous Shafer) = extension du fichier
> Andrij pour arbitrage terrain. Aucune urgence live : V4 ON les gère déjà.

---

## Annexe — fichiers produits (READ-ONLY, non appliqués)
- `docs/TRAFIC_VEHICULES_2026-07-15.csv` (177 véh.)
- `docs/DENYLIST_TRAFIC_HORSPANEL_2026-07-15.csv` (818 FP prouvés — **dry-run, aucun apply**)
- `docs/ANDRIJ_TRAFIC_HORSPANEL_2026-07-15.csv` (806 indécidables — extension Andrij)
- Outils : `scripts/traffic_analysis.py`, `scripts/traffic_triage.py`. Aucune écriture DB/override/Git.
