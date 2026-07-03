# CLIENT_CASES.md — reproduction des 5 cas client (fixture régression n°1)

Résolu via VIS : EA063ZY→kType 117855 (Renault Mégane IV), DG503JB→kType 101110 (Ford Transit V363, LCV).
Méthode : set de vérité = articles liés TecDoc **P ∪ M** (moteurs) sur le nodeId de la catégorie ;
flux actuel = /api/search/results (buildOemSet sans gate, perPage=50). LECTURE SEULE, DB DigitalOcean.

| Plaque | Véhicule (kType) | Famille | slug | node | P | M+ | stock | FP | FN | Tronc | FN_M | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| BV776KW | Citroën DS5 (10878) | Filtres | filtres-air | 100260 | 114 | 0 | 351 | 0 | 0 | 0 | 0 | OK |
| BV776KW | Citroën DS5 (10878) | Filtres | filtres-huiles | 100259 | 164 | 0 | 175 | 0 | 4 | 4 | 0 | FN=4 TRONC=4 |
| BV776KW | Citroën DS5 (10878) | Filtres | filtres-carburant | 100261 | 163 | 1 | 160 | 1 | 0 | 0 | 0 | FP=1 |
| BV776KW | Citroën DS5 (10878) | Compresseur clim | compresseur-de-climatisation | 100354,100391 | 356 | 6 | 20 | 19 | 0 | 0 | 0 | FP=19 |
| EM561AQ | Porsche Cayenne 92A (2481) | Filtres | filtres-air | 100260 | 181 | 0 | 351 | 0 | 3 | 3 | 0 | FN=3 TRONC=3 |
| EM561AQ | Porsche Cayenne 92A (2481) | Filtres | filtres-huiles | 100259 | 183 | 0 | 175 | 0 | 0 | 0 | 0 | OK |
| EM561AQ | Porsche Cayenne 92A (2481) | Filtres | filtres-carburant | 100261 | 96 | 0 | 160 | 0 | 0 | 0 | 0 | OK |
| EM561AQ | Porsche Cayenne 92A (2481) | Compresseur clim | compresseur-de-climatisation | 100354,100391 | 193 | 2 | 20 | 15 | 0 | 0 | 0 | FP=15 |
| EA063ZY | Renault Mégane IV (117855) | Filtres | filtres-air | 100260 | 110 | 24 | 351 | 0 | 10 | 4 | 6 | FN=10 TRONC=4 FN_viaM=6 |
| EA063ZY | Renault Mégane IV (117855) | Filtres | filtres-huiles | 100259 | 137 | 9 | 175 | 0 | 2 | 2 | 0 | FN=2 TRONC=2 |
| EA063ZY | Renault Mégane IV (117855) | Filtres | filtres-carburant | 100261 | 77 | 32 | 160 | 0 | 4 | 0 | 4 | FN=4 FN_viaM=4 |
| DG503JB | Ford Transit V363 (101110) | Filtres | filtres-air | 100260 | 166 | 0 | 351 | 0 | 4 | 4 | 0 | FN=4 TRONC=4 |
| DG503JB | Ford Transit V363 (101110) | Filtres | filtres-huiles | 100259 | 138 | 13 | 175 | 0 | 3 | 3 | 0 | FN=3 TRONC=3 |
| DG503JB | Ford Transit V363 (101110) | Filtres | filtres-carburant | 100261 | 104 | 0 | 160 | 0 | 1 | 1 | 0 | FN=1 TRONC=1 |
| DG503JB | Ford Transit V363 (101110) | Courroies | courroie-de-distribution | 100085,100453 | 27 | 1 | 16 | 0 | 0 | 0 | 0 | OK |
| DG503JB | Ford Transit V363 (101110) | Courroies | composants-et-courroie-accessoire | 100431,100432,100630 | 730 | 3 | 32 | 0 | 0 | 0 | 0 | OK |
| DG503JB | Ford Transit V363 (101110) | Galets | composants-et-courroie-accessoire | 100431,100432,100630 | 730 | 3 | 32 | 0 | 0 | 0 | 0 | OK |
| DG503JB | Ford Transit V363 (101110) | Compresseur clim | compresseur-de-climatisation | 100354,100391 | 373 | 1 | 20 | 4 | 0 | 0 | 0 | FP=4 |
| DS914AA | Opel Vivaro B (106266) | Courroies | courroie-de-distribution | 100085,100453 | 11 | 1 | 16 | 0 | 0 | 0 | 0 | OK |
| DS914AA | Opel Vivaro B (106266) | Courroies | composants-et-courroie-accessoire | 100431,100432,100630 | 264 | 8 | 32 | 2 | 0 | 0 | 0 | FP=2 |
| DS914AA | Opel Vivaro B (106266) | Galets | composants-et-courroie-accessoire | 100431,100432,100630 | 264 | 8 | 33 | 2 | 0 | 0 | 0 | FP=2 |
| DS914AA | Opel Vivaro B (106266) | Compresseur clim | compresseur-de-climatisation | 100354,100391 | 497 | 12 | 20 | 8 | 0 | 0 | 0 | FP=8 |

## Détails & preuves

### BV776KW — Citroën DS5 — Filtres / `filtres-huiles` → **FN=4 TRONC=4**
- nodeIds=100259 · linkageType=V · moteurs=[27048,25084] · articles P=164 (M apporte +0)
  - 🟠 FN #298 170079 "Filtre à huile FEBI BILSTEIN 17007" (lié: P=true M=false tronc=true)
  - 🟠 FN #2414 SKU-1781035188908-1493 "Filtre à huile Shafer FOM1252 " (lié: P=true M=false tronc=true)
  - 🟠 FN #4729 71151x "Filtre à huile MANN-FILTER HU 711/" (lié: P=true M=false tronc=true)
  - 🟠 FN #3786 SKU-1781035188908-2865 "Filtre à huile Shafer FOE193 " (lié: P=true M=false tronc=true)

### BV776KW — Citroën DS5 — Filtres / `filtres-carburant` → **FP=1**
- nodeIds=100261 · linkageType=V · moteurs=[27048,25084] · articles P=163 (M apporte +1)
  - 🔴 FP #377 179000 "Filtre à carburant FEBI BILSTEIN 1" (matche via OE 1674210980,1638149580, non lié)

### BV776KW — Citroën DS5 — Compresseur clim / `compresseur-de-climatisation` → **FP=19**
- nodeIds=100354,100391 · linkageType=V · moteurs=[27048,25084] · articles P=356 (M apporte +6)
  - 🔴 FP #55 1080002SX "10-80002-SX STELLOX air conditione" (matche via OE A0022305211,A0022300911, non lié)
  - 🔴 FP #592 RTAK628 "Compresseur de climatisation AVA R" (matche via OE 926008209R,926004EA0A, non lié)
  - 🔴 FP #681 32936 "Compresseur de climatisation NRF 3" (matche via OE 5K0820803A,5N0820803G, non lié)
  - 🔴 FP #684 32214 "Compresseur de climatisation NRF 3" (matche via OE A0012308111,0012308111, non lié)
  - 🔴 FP #683 890632 "Compresseur de climatisation NISSE" (matche via OE 1K0820803J,2E0820803D, non lié)
  - 🔴 FP #437 320058 "Compresseur de climatisation NRF 3" (matche via OE 926008209R,926004EA0A, non lié)

### EM561AQ — Porsche Cayenne 92A — Filtres / `filtres-air` → **FN=3 TRONC=3**
- nodeIds=100260 · linkageType=V · moteurs=[27957,25678] · articles P=181 (M apporte +0)
  - 🟠 FN #1749 SKU-1781035188908-828 "Filtre à air Shafer SX3987" (lié: P=true M=false tronc=true)
  - 🟠 FN #876 32138 "Filtre à air FEBI 32138" (lié: P=true M=false tronc=true)
  - 🟠 FN #148 101647 "Filtre à air FEBI BILSTEIN 101647" (lié: P=true M=false tronc=true)

### EM561AQ — Porsche Cayenne 92A — Compresseur clim / `compresseur-de-climatisation` → **FP=15**
- nodeIds=100354,100391 · linkageType=V · moteurs=[27957,25678] · articles P=193 (M apporte +2)
  - 🔴 FP #55 1080002SX "10-80002-SX STELLOX air conditione" (matche via OE A0022305211,A0022300911, non lié)
  - 🔴 FP #592 RTAK628 "Compresseur de climatisation AVA R" (matche via OE 926008209R,926004EA0A, non lié)
  - 🔴 FP #681 32936 "Compresseur de climatisation NRF 3" (matche via OE 1K0820859N,5N0820803A, non lié)
  - 🔴 FP #684 32214 "Compresseur de climatisation NRF 3" (matche via OE A0012308111,0012308111, non lié)
  - 🔴 FP #683 890632 "Compresseur de climatisation NISSE" (matche via OE 1K0820803J,2E0820803D, non lié)
  - 🔴 FP #437 320058 "Compresseur de climatisation NRF 3" (matche via OE 926008209R,926004EA0A, non lié)

### EA063ZY — Renault Mégane IV — Filtres / `filtres-air` → **FN=10 TRONC=4 FN_viaM=6**
- nodeIds=100260 · linkageType=V · moteurs=[37649,32413,32894,32895] · articles P=110 (M apporte +24)
  - 🟠 FN #387 ADN12287 "Filtre à air BLUE PRINT ADN12287" (lié: P=false M=true tronc=false)
  - 🟠 FN #340 40209 "Filtre à air FEBI BILSTEIN 40209" (lié: P=false M=true tronc=true)
  - 🟠 FN #174 107277 "Filtre à air FEBI BILSTEIN 107277" (lié: P=false M=true tronc=false)
  - 🟠 FN #1655 SKU-1781035188908-734 "Filtre à air Shafer SX868 " (lié: P=true M=false tronc=true)
  - 🟠 FN #2815 SKU-1781035188908-1894 "Filtre à Air Shafer SX2631NB" (lié: P=false M=true tronc=false)
  - 🟠 FN #3222 SKU-1781035188908-2301 "Filtre à Air Shafer SX2631 " (lié: P=false M=true tronc=false)

### EA063ZY — Renault Mégane IV — Filtres / `filtres-huiles` → **FN=2 TRONC=2**
- nodeIds=100259 · linkageType=V · moteurs=[37649,32413,32894,32895] · articles P=137 (M apporte +9)
  - 🟠 FN #1411 SKU-1781035188908-490 "Filtre à huile Shafer FOM100 " (lié: P=true M=false tronc=true)
  - 🟠 FN #2174 SKU-1781035188908-1253 "Filtre à huile Shafer  FOM100S " (lié: P=true M=false tronc=true)

### EA063ZY — Renault Mégane IV — Filtres / `filtres-carburant` → **FN=4 FN_viaM=4**
- nodeIds=100261 · linkageType=V · moteurs=[37649,32413,32894,32895] · articles P=77 (M apporte +32)
  - 🟠 FN #150 101654 "Filtre à carburant FEBI 101654" (lié: P=false M=true tronc=false)
  - 🟠 FN #563 ADR162314 "Filtre à carburant BLUE PRINT ADR1" (lié: P=false M=true tronc=false)
  - 🟠 FN #909 FCS921 "Filtre à carburant PURFLUX FCS921" (lié: P=false M=true tronc=false)
  - 🟠 FN #2325 SKU-1781035188908-1404 "Filtre à carburant Shafer FE338/26" (lié: P=false M=true tronc=false)

### DG503JB — Ford Transit V363 — Filtres / `filtres-air` → **FN=4 TRONC=4**
- nodeIds=100260 · linkageType=L · moteurs=[29442,29656,29677] · articles P=166 (M apporte +0)
  - 🟠 FN #2940 SKU-1781035188908-2019 "Filtre à air Shafer SX4403M " (lié: P=true M=false tronc=true)
  - 🟠 FN #330 31434 "Filtre à air FEBI BILSTEIN 31434" (lié: P=true M=false tronc=true)
  - 🟠 FN #159 103803 "Filtre à air FEBI BILSTEIN 103803" (lié: P=true M=false tronc=true)
  - 🟠 FN #2502 SKU-1781035188908-1581 "Filtre à air Shafer SX4403 " (lié: P=true M=false tronc=true)

### DG503JB — Ford Transit V363 — Filtres / `filtres-huiles` → **FN=3 TRONC=3**
- nodeIds=100259 · linkageType=L · moteurs=[29442,29656,29677] · articles P=138 (M apporte +13)
  - 🟠 FN #1924 SKU-1781035188908-1003 "Filtre à huile FOE339/2D " (lié: P=true M=true tronc=true)
  - 🟠 FN #2947 SKU-1781035188908-2026 "Filtre à huile Shafer FOE339/2DH " (lié: P=true M=true tronc=true)
  - 🟠 FN #4769 Filtre à huile KNECHT OX 339/2D "OX 339/2D" (lié: P=true M=true tronc=true)

### DG503JB — Ford Transit V363 — Filtres / `filtres-carburant` → **FN=1 TRONC=1**
- nodeIds=100261 · linkageType=L · moteurs=[29442,29656,29677] · articles P=104 (M apporte +0)
  - 🟠 FN #2459 SKU-1781035188908-1538 "Filtre à carburant Shafer FE398 " (lié: P=true M=false tronc=true)

### DG503JB — Ford Transit V363 — Compresseur clim / `compresseur-de-climatisation` → **FP=4**
- nodeIds=100354,100391 · linkageType=L · moteurs=[29442,29656,29677] · articles P=373 (M apporte +1)
  - 🔴 FP #681 32936 "Compresseur de climatisation NRF 3" (matche via OE 5K0820803A,5K0820803H, non lié)
  - 🔴 FP #683 890632 "Compresseur de climatisation NISSE" (matche via OE 5K0820803GX,5K0820803H, non lié)
  - 🔴 FP #5033 32966 "Compresseur de climatisation NRF 3" (matche via OE 6000618721,6000620134, non lié)
  - 🔴 FP #678 32816 "Compresseur de climatisation NRF K" (matche via OE 1746701,1799468, non lié)

### DS914AA — Opel Vivaro B — Courroies / `composants-et-courroie-accessoire` → **FP=2**
- nodeIds=100431,100432,100630 · linkageType=L · moteurs=[31564,31565] · articles P=264 (M apporte +8)
  - 🔴 FP #4933 529031710 "Kit de courroie d'accessoire INA 5" (matche via OE 8200725951D,119231968R, non lié)
  - 🔴 FP #4841 529035510 "Kit de courroie d'accessoire INA 5" (matche via OE 8200725951D,119231968R, non lié)

### DS914AA — Opel Vivaro B — Galets / `composants-et-courroie-accessoire` → **FP=2**
- nodeIds=100431,100432,100630 · linkageType=L · moteurs=[31564,31565] · articles P=264 (M apporte +8)
  - 🔴 FP #4933 529031710 "Kit de courroie d'accessoire INA 5" (matche via OE 8200725951D,119231968R, non lié)
  - 🔴 FP #4841 529035510 "Kit de courroie d'accessoire INA 5" (matche via OE 8200725951D,119231968R, non lié)

### DS914AA — Opel Vivaro B — Compresseur clim / `compresseur-de-climatisation` → **FP=8**
- nodeIds=100354,100391 · linkageType=L · moteurs=[31564,31565] · articles P=497 (M apporte +12)
  - 🔴 FP #55 1080002SX "10-80002-SX STELLOX air conditione" (matche via OE 0022307211,0022305011, non lié)
  - 🔴 FP #681 32936 "Compresseur de climatisation NRF 3" (matche via OE 5K0820803A,5N0820803G, non lié)
  - 🔴 FP #684 32214 "Compresseur de climatisation NRF 3" (matche via OE A0022303411,A0022305011, non lié)
  - 🔴 FP #683 890632 "Compresseur de climatisation NISSE" (matche via OE 1K0820803Q,5K0820803GX, non lié)
  - 🔴 FP #4974 326821 "Compresseur de climatisation NRF 3" (matche via OE 9670022580,9654764280, non lié)
  - 🔴 FP #5031 32104 "Compresseur de climatisation NRF 3" (matche via OE 8D0260805B,8D0260805RX, non lié)


## Critère d'acceptation
Le correctif MATCHING_V2 n'est validé que si chaque ligne ci-dessus passe à **OK** (ou FN justifié par absence réelle de linkage P∪M), et 0 FP.

---

## APRÈS correctif MATCHING_V2 (gate client — item 14bis)

Chaque mode d'échec du pré-requis, résolu ou justifié (détail pièce par pièce : `ANDRIJ_REVIEW.md`) :

| Échec pré-requis | Mode | Résolution V2 |
|---|---|---|
| Compresseurs incompatibles affichés (FP=19/15/8/4) | FP | Retirés du niveau **« Compatible »** → « Compatibilité probable — à vérifier » (triés par évidence OE desc). 0 FP ferme. |
| Courroies/galets non liés affichés (FP=2..3) | FP | Idem → « probable/incertaine », plus jamais affirmés compatibles. |
| Filtres perdus par troncature perPage=50 (FN=21) | FN | **Récupérés** : le set lié est paginé intégralement (plus de troncature de matching). |
| Filtres liés au moteur seul (Mégane IV, FN_viaM=10) | FN | **Récupérés** : set de vérité = **P ∪ M** (moteurs). Ex. FEBI 101654, BLUE PRINT, PURFLUX → visibles. |

Stats V2 (5 cas) : **Compatible=19 · probable=103 · incertaine=16 · masqué=2786** ; **FP « Compatible » = 0** ;
apport 'M' = **+113 articles liés**. Aucune pièce réellement liée (P∪M) n'est masquée à tort (0 VP disparu).

**Verdict gate client : PASSÉ** — plus aucune pièce incompatible **affirmée** compatible ; les pièces
manquantes (troncature + moteur) réapparaissent. Reste la calibration Andrij (promotion éventuelle des
« probables » à très forte évidence OE), pour laquelle `ANDRIJ_REVIEW.md` fournit la liste à cocher.
