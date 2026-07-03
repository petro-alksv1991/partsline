# BINARY_REPORT.md — audit final avant bascule binaire (lecture seule)

DB DigitalOcean + TecDoc live. Aucune modification (ni code prod, ni crossCodes). 3 parties : classification
des crossCodes (A), comparatif des règles binaires R0/R1/R2 (B), synthèse & verdict (C).

## PARTIE A — Classification des crossCodes (searchType=10 exact)

Échantillon : 3000 réfs uniques Shafer + 500 non-Shafer.

| Classe | Shafer | % | Non-Shafer | % |
|---|---|---|---|---|
| OE | 296 | 9.9% | 119 | 23.8% |
| IAM | 2641 | 88.0% | 367 | 73.4% |
| EAN | 0 | 0.0% | 0 | 0.0% |
| INCONNUE | 63 | 2.1% | 14 | 2.8% |
| ERR | 0 | 0.0% | 0 | 0.0% |

**Top 10 constructeurs OE trouvés :**
- OPEL (mfrId 84) : 300
- MERCEDES-BENZ (mfrId 74) : 199
- BMW (mfrId 16) : 141
- RENAULT (mfrId 93) : 110
- FIAT (mfrId 35) : 97
- PEUGEOT (mfrId 88) : 92
- CITROËN (mfrId 21) : 85
- VAUXHALL (mfrId 117) : 78
- GENERAL MOTORS (mfrId 753) : 77
- FORD (mfrId 36) : 63

**Top 15 marques IAM trouvées :**
- RIDEX (mfrId 5211) : 389
- STARK (mfrId 5210) : 250
- BLUE PRINT (mfrId 3063) : 96
- WILMINK GROUP (mfrId 4197) : 94
- A.Z. Meisterteile (mfrId 6237) : 64
- 1A FIRST AUTOMOTIVE (mfrId 4156) : 56
- A.B.S. (mfrId 2408) : 40
- MASTER-SPORT GERMANY (mfrId 3081) : 34
- VAICO (mfrId 2199) : 31
- FEBI BILSTEIN (mfrId 797) : 30
- COMLINE (mfrId 3242) : 30
- DENCKERMANN (mfrId 3503) : 30
- BORG & BECK (mfrId 1847) : 26
- KAMOKA (mfrId 3499) : 26
- Castrol Filters (mfrId 8217) : 25

## PARTIE B — Comparatif R0 / R1 / R2 (66 combos uniques)

| Règle | Total affichés | FP résiduels (linkage=0) | Combos à 0 affiché | Ex-LINKED perdus |
|---|---|---|---|---|
| R0 (LINKED) | 61 | 0 | 33 | 0 |
| R1 (+OE_BRAND) | 239 | 177 | 18 | 0 |
| R2 (+IAM_XREF) | 277 | 215 | 18 | 0 |

Couverture Shafer sous R2 (SKU Shafer affichés ≥1×) : **78**

### Combos tombant à 0 affiché
- R0 : DS5/filtres-carburant, DS5/compresseur-de-climatisation, Cayenne/compresseur-de-climatisation, Transit/filtres-huiles, Transit/courroie-de-distribution, Transit/composants-et-courroie-accessoire, Transit/compresseur-de-climatisation, Vivaro/courroie-de-distribution, Volvo V40/filtres-air, Volvo V40/composants-et-courroie-accessoire, Volvo V40/compresseur-de-climatisation, Hyundai Tucson/filtres-air, Hyundai Tucson/plaquettes-de-frein, Hyundai Tucson/composants-et-courroie-accessoire, Hyundai Tucson/compresseur-de-climatisation, Renault Talisman/compresseur-de-climatisation, Trafic/composants-et-courroie-accessoire, Iveco Daily/composants-et-courroie-accessoire, Iveco Daily/compresseur-de-climatisation, Lexus RX/plaquettes-de-frein, Lexus RX/composants-et-courroie-accessoire, Lexus RX/compresseur-de-climatisation, Cayenne/composants-et-courroie-accessoire, Classe M/composants-et-courroie-accessoire, Sprinter Châssis/filtres-air, Piaggio X8/filtres-air, Piaggio X8/plaquettes-de-frein, Piaggio X8/composants-et-courroie-accessoire, Piaggio X8/compresseur-de-climatisation, Aixam/filtres-air, Aixam/plaquettes-de-frein, Aixam/composants-et-courroie-accessoire, Aixam/compresseur-de-climatisation
- R1 : Transit/courroie-de-distribution, Volvo V40/composants-et-courroie-accessoire, Hyundai Tucson/plaquettes-de-frein, Hyundai Tucson/composants-et-courroie-accessoire, Hyundai Tucson/compresseur-de-climatisation, Iveco Daily/composants-et-courroie-accessoire, Iveco Daily/compresseur-de-climatisation, Lexus RX/plaquettes-de-frein, Lexus RX/composants-et-courroie-accessoire, Lexus RX/compresseur-de-climatisation, Piaggio X8/filtres-air, Piaggio X8/plaquettes-de-frein, Piaggio X8/composants-et-courroie-accessoire, Piaggio X8/compresseur-de-climatisation, Aixam/filtres-air, Aixam/plaquettes-de-frein, Aixam/composants-et-courroie-accessoire, Aixam/compresseur-de-climatisation
- R2 : Transit/courroie-de-distribution, Volvo V40/composants-et-courroie-accessoire, Hyundai Tucson/plaquettes-de-frein, Hyundai Tucson/composants-et-courroie-accessoire, Hyundai Tucson/compresseur-de-climatisation, Iveco Daily/composants-et-courroie-accessoire, Iveco Daily/compresseur-de-climatisation, Lexus RX/plaquettes-de-frein, Lexus RX/composants-et-courroie-accessoire, Lexus RX/compresseur-de-climatisation, Piaggio X8/filtres-air, Piaggio X8/plaquettes-de-frein, Piaggio X8/composants-et-courroie-accessoire, Piaggio X8/compresseur-de-climatisation, Aixam/filtres-air, Aixam/plaquettes-de-frein, Aixam/composants-et-courroie-accessoire, Aixam/compresseur-de-climatisation

### FP résiduels R1 (affiché via OE du groupe mais NON lié)
- DS5/filtres-huiles #302 172627 « Filtre à huile FEBI BILSTEIN 1 » — OE C2S29685 cons=84
- DS5/filtres-huiles #3621 SKU-1781035188908-2700 « Filtre à huile Shafer FOM216  » — OE 1616399880 cons=88
- DS5/filtres-huiles #850 OC534 « Filtre à huile KNECHT OC 534 » — OE 1109Y3 cons=21,88
- DS5/filtres-huiles #1073 SKU-1781035188908-152 « Filtre à huile Shafer FOE205/2 » — OE C2S29685 cons=84
- DS5/filtres-huiles #1924 SKU-1781035188908-1003 « Filtre à huile FOE339/2D  » — OE 31375029 cons=120,21
- DS5/filtres-huiles #2414 SKU-1781035188908-1493 « Filtre à huile Shafer FOM1252  » — OE 9808867880 cons=2,35,64,88
- DS5/filtres-huiles #2947 SKU-1781035188908-2026 « Filtre à huile Shafer FOE339/2 » — OE 30650798 cons=120,84,36,21
- DS5/filtres-huiles #545 172618 « Filtre à huile FEBI BILSTEIN 1 » — OE 1109Z6 cons=21,4468
- DS5/filtres-carburant #377 179000 « Filtre à carburant FEBI BILSTE » — OE 1674210980 cons=21,88
- DS5/filtres-carburant #2603 SKU-1781035188908-1682 « Filtre à carburant  Shafer FE2 » — OE 93181377 cons=84
- DS5/filtres-carburant #575 26336 « Filtre à carburant FEBI BILSTE » — OE 93181377 cons=84
- DS5/compresseur-de-climatisation #4974 326821 « Compresseur de climatisation N » — OE 9670022580 cons=21
- DS5/compresseur-de-climatisation #5032 32921 « NRF 32921 Compresseur de clim » — OE 9828685080 cons=21,804,88
- DS5/compresseur-de-climatisation #5033 32966 « Compresseur de climatisation N » — OE 4421833 cons=84
- DS5/compresseur-de-climatisation #4816 32427 « Compresseur de climatisation N » — OE 1854190 cons=84
- Cayenne/filtres-air #364 LX 792 « Filtre à air KNECHT LX 792 » — OE 7L0201849 cons=5,121,4896,104,106,253
- Cayenne/filtres-air #3864 SKU-1781035188908-2943 « Filtre à аir Shafer SX792M  » — OE 7L0129620 cons=253,121,5,4896,104,106,92,1820,93
- Cayenne/filtres-air #3865 SKU-1781035188908-2944 « Filtre à аir Shafer SX792MNB » — OE 7L0129620 cons=253,121,5,4896,104,106,92,1820,93
- Cayenne/filtres-air #1379 SKU-1781035188908-458 « Filtre à аir Shafer SX792NB » — OE 7L0129620 cons=253,121,5,4896,104,106,92,1820,93
- Cayenne/filtres-air #3599 SKU-1781035188908-2678 « Filtre à аir Shafer SX792  » — OE 7L0129620 cons=253,121,5,4896,104,106,92,1820,93
- Cayenne/filtres-huiles #1809 SKU-1781035188908-888 « Filtre à huile Shafer FOE196/3 » — OE 057115561M cons=253,5,2858,121,4896,104,106,92
- Cayenne/filtres-huiles #3249 SKU-1781035188908-2328 « Filtre à huile Shafer FOE379D » — OE 06D115562 cons=5,121,106
- Cayenne/filtres-huiles #3334 SKU-1781035188908-2413 « Filtre à huile Shafer FOE196/1 » — OE 057115561L cons=253,5,4896,121
- Cayenne/filtres-carburant #1462 SKU-1781035188908-541 « Filtre à carburant Shafer FE34 » — OE 7P6127177 cons=253,121,5,4896,104,106,92
- Cayenne/compresseur-de-climatisation #681 32936 « Compresseur de climatisation N » — OE 5Q0820803R cons=5
- Cayenne/compresseur-de-climatisation #683 890632 « Compresseur de climatisation N » — OE 1K0820803J cons=253,5,104,106,121
- Cayenne/compresseur-de-climatisation #679 32263 « Compresseur de climatisation N » — OE 8E0260805CA cons=5
- Mégane/filtres-air #198 109084 « Filtre à air FEBI BILSTEIN 109 » — OE 165463884R cons=93
- Mégane/filtres-air #387 ADN12287 « Filtre à air BLUE PRINT ADN122 » — OE 165464BA1A cons=93
- Mégane/filtres-air #5046 179908 « Filtre à air FEBI BILSTEIN 179 » — OE 6080940700 cons=74,93,26,1138
- Mégane/filtres-air #2815 SKU-1781035188908-1894 « Filtre à Air Shafer SX2631NB » — OE 8200788425 cons=93
- Mégane/filtres-air #1923 SKU-1781035188908-1002 « Filtre à Air Shafer SX4138  » — OE 165464BA1A cons=93
- Mégane/filtres-air #3222 SKU-1781035188908-2301 « Filtre à Air Shafer SX2631  » — OE 8200788425 cons=93
- Mégane/filtres-air #1689 SKU-1781035188908-768 « Filtre à Air Shafer SX3014  » — OE 8200885185 cons=93
- Mégane/filtres-air #3410 SKU-1781035188908-2489 « Filtre à Air Shafer SX2631M  » — OE 165462862R cons=93
- Mégane/filtres-air #3913 SKU-1781035188908-2992 « Filtre à Air Shafer SX2631MNB  » — OE 165462862R cons=93
- Mégane/filtres-huiles #599 32223 « Filtre à huile FEBI BILSTEIN 3 » — OE 152086F901 cons=80
- Mégane/filtres-huiles #613 f026407396 « Filtre à huile BOSCH F 026 407 » — OE 8671004329 cons=93
- Mégane/filtres-huiles #899 026407176 « Filtre à huile BOSCH F 026 407 » — OE 152085488R cons=93,139,4260,1526,80,694
- Mégane/filtres-huiles #1411 SKU-1781035188908-490 « Filtre à huile Shafer FOM100  » — OE 152086F905 cons=80
- Mégane/filtres-huiles #2174 SKU-1781035188908-1253 « Filtre à huile Shafer  FOM100S » — OE 152086F905 cons=80
- Mégane/filtres-huiles #2338 SKU-1781035188908-1417 « Filtre à huile Shafer FOM196  » — OE 1520831U0B cons=80,1526
- Mégane/filtres-huiles #2444 SKU-1781035188908-1523 « Filtre à huile Shafer FOM467 » — OE 8671014026 cons=93
- Mégane/filtres-huiles #4923 OC727 « Filtre à huile KNECHT OC 727 » — OE 8671017369 cons=93,139
- Mégane/filtres-huiles #3056 SKU-1781035188908-2135 « Filtre à huile FOM195 - Shafer » — OE 7700112686 cons=80,93,109
- Mégane/filtres-carburant #604 F026402165 « Filtre à carburant BOSCH F 026 » — OE 164005420R cons=139,93,4260
- Mégane/filtres-carburant #673 HDF887 « Filtre à carburant DELPHI HDF8 » — OE 164005033R cons=93
- Mégane/filtres-carburant #909 FCS921 « Filtre à carburant PURFLUX FCS » — OE 164000862R cons=93,139
- Mégane/filtres-carburant #2325 SKU-1781035188908-1404 « Filtre à carburant Shafer FE33 » — OE 164038815R cons=139,93
- Mégane/filtres-carburant #3568 SKU-1781035188908-2647 « Filtre à carburant Shafer FM48 » — OE 8660003050 cons=93
- Transit/filtres-air #2940 SKU-1781035188908-2019 « Filtre à air Shafer SX4403M  » — OE 2011999 cons=36
- Transit/filtres-air #330 31434 « Filtre à air FEBI BILSTEIN 314 » — OE 1S719601AB cons=36
- Transit/filtres-air #380 31151 « Filtre à air FEBI BILSTEIN 311 » — OE 4486167 cons=36,80
- Transit/filtres-air #159 103803 « Filtre à air FEBI BILSTEIN 103 » — OE 2011999 cons=36
- Transit/filtres-air #971 SKU-1781035188908-50 « Filtre à аir Shafer SX978  » — OE 1S719601AB cons=36
- Transit/filtres-air #2974 SKU-1781035188908-2053 « Filtre à Air Shafer SX2065/1  » — OE C35009 cons=36
- Transit/filtres-air #2502 SKU-1781035188908-1581 « Filtre à air Shafer SX4403  » — OE 2011999 cons=36
- Transit/filtres-huiles #195 109018 « Filtre à huile FEBI BILSTEIN 1 » — OE GK2Q6714AA cons=36
- Transit/filtres-huiles #842 W7034 « Filtre à huile MANN-FILTER W 7 » — OE 2007929 cons=36
- Transit/filtres-huiles #1924 SKU-1781035188908-1003 « Filtre à huile FOE339/2D  » — OE 1109AJ cons=21,88,804,84,35,36
- Transit/filtres-huiles #2414 SKU-1781035188908-1493 « Filtre à huile Shafer FOM1252  » — OE 9808867880 cons=21,35,88,804,2,255,36,64,4468,1820,2891,20,55
- Transit/filtres-huiles #854 OC1414 « Filtre à huile KNECHT OC 1414 » — OE 2007929 cons=36
- Transit/filtres-huiles #2947 SKU-1781035188908-2026 « Filtre à huile Shafer FOE339/2 » — OE 1109CL cons=21,88,804,84,35,36
- Transit/filtres-huiles #4769 Filtre à huile KNECHT OX 339/2D « OX 339/2D » — OE 1109AJ cons=21,88,804,84,35,36
- Transit/filtres-carburant #3340 SKU-1781035188908-2419 « Filtre à carburant Shafer FE38 » — OE CC119176AA cons=36,5470,776
- Transit/composants-et-courroie-accessoire #5120 4PK922 « Courroie trapézoïdale à nervur » — OE 4009Q4 cons=21,88,36,804,4468
- Transit/compresseur-de-climatisation #678 32816 « Compresseur de climatisation N » — OE 1746701 cons=36
- Vivaro/courroie-de-distribution #4938 VKML86001 « Kit chaîne de distribution SKF » — OE 4449126 cons=84
- Vivaro/composants-et-courroie-accessoire #4933 529031710 « Kit de courroie d'accessoire I » — OE 8200725951 cons=80,93,139,84
- Vivaro/composants-et-courroie-accessoire #4841 529035510 « Kit de courroie d'accessoire I » — OE 8200725951 cons=80,93,139,84
- Vivaro/compresseur-de-climatisation #4974 326821 « Compresseur de climatisation N » — OE 9670022580 cons=21
- Vivaro/compresseur-de-climatisation #4816 32427 « Compresseur de climatisation N » — OE 1854190 cons=84
- Audi A4/filtres-air #3577 SKU-1781035188908-2656 « Filtre à air Shafer SX2046  » — OE 8R0133843K cons=253,121,5,4896,104,106,2858,92
- Audi A4/filtres-air #3223 SKU-1781035188908-2302 « Filtre à Air Shafer SX2092D  » — OE 8K0133843D cons=121
- Audi A4/filtres-air #3810 SKU-1781035188908-2889 «  Filtre à air Shafer SX2046NB  » — OE 8R0133843K cons=253,121,5,4896,104,106,2858,92
- Audi A4/plaquettes-de-frein #257 13046027702 « Jeu de plaquettes de frein ATE » — OE 4G0698451K cons=5
- Audi A4/plaquettes-de-frein #4667 GDB1622 « Jeu de plaquettes de frein TRW » — OE 1K0698451 cons=5,121,106,253
- Audi A4/plaquettes-de-frein #740 2355402 « Jeu de plaquettes de frein TEX » — OE 8E0698451 cons=5,121,106,2859
- Audi A4/plaquettes-de-frein #743 2391401 « Jeu de plaquettes de frein TEX » — OE 8E0698451J cons=5,104,253,121
- Audi A4/plaquettes-de-frein #750 2433301 « Jeu de plaquettes de frein TEX » — OE 5N0698151A cons=121
- Audi A4/plaquettes-de-frein #800 2448301 « Jeu de plaquettes de frein TEX » — OE 1K0698451L cons=253,3530,121
- Audi A4/plaquettes-de-frein #880 GDB1330 « Jeu de plaquettes de frein TRW » — OE 4B0698451A cons=106,117
- Audi A4/plaquettes-de-frein #4673 GDB1328 « Jeu de plaquettes de frein TRW » — OE 0986466683 cons=121
- Audi A4/plaquettes-de-frein #5054 LP1911 « Jeu de plaquettes de frein DEL » — OE 7E0698451B cons=121,253
- Audi A4/plaquettes-de-frein #5055 13046028822 « Jeu de plaquettes de frein ATE » — OE 7E0698451A cons=121
- Audi A4/plaquettes-de-frein #5056 LP1920 « Jeu de plaquettes de frein DEL » — OE 8E0698451P cons=5
- Audi A4/plaquettes-de-frein #4865 13047028202 « Jeu de plaquettes de frein ATE » — OE 1J0698451 cons=104,2859
- Audi A4/composants-et-courroie-accessoire #221 529050010 « Kit de courroie d'accessoire I » — OE 06H903137C cons=121,253,5
- Audi A4/composants-et-courroie-accessoire #759 529058610 « Kit de courroie d'accessoire I » — OE 038903315AG cons=5,104,106,121,253
- Audi A4/composants-et-courroie-accessoire #4932 529047510 « Kit de courroie d'accessoire I » — OE 038903315AD cons=5,104,106,121,253
- Audi A4/compresseur-de-climatisation #681 32936 « Compresseur de climatisation N » — OE 5K0820803A cons=253,5,104,106,121
- Audi A4/compresseur-de-climatisation #683 890632 « Compresseur de climatisation N » — OE 1K0820803J cons=253,5,104,106,121
- Audi A4/compresseur-de-climatisation #4764 32148 « Compresseur de climatisation N » — OE 7H0820805G cons=253,121
- Volvo V40/filtres-air #1198 SKU-1781035188908-277 « Filtre à Air Shafer SX4233  » — OE 31370089 cons=120
- Volvo V40/filtres-air #352 C 29 021 « Filtre à air MANN-FILTER C 29  » — OE 31370089 cons=120
- Volvo V40/filtres-air #3649 SKU-1781035188908-2728 « Filtre à Air Shafer SX1591/2  » — OE 30723179 cons=120
- Volvo V40/filtres-air #2552 SKU-1781035188908-1631 « Filtre à air Shafer SX4234  » — OE 31368022 cons=120
- Volvo V40/plaquettes-de-frein #224 13046071882 « Jeu de plaquettes de frein ATE » — OE 31262705 cons=120
- Volvo V40/plaquettes-de-frein #411 13046071942 « Jeu de plaquettes de frein ATE » — OE 93183140 cons=138,84,99,117,819,21,801,36,56,72,93,120,4604,753,103,776
- Volvo V40/compresseur-de-climatisation #678 32816 « Compresseur de climatisation N » — OE 31291251 cons=120,36
- Hyundai Tucson/filtres-air #3518 SKU-1781035188908-2597 « Filtre à Air Shafer SX3677  » — OE C28040 cons=183
- Renault Talisman/filtres-air #5046 179908 « Filtre à air FEBI BILSTEIN 179 » — OE 6080940700 cons=74,93,1138
- Renault Talisman/filtres-air #1310 SKU-1781035188908-389 « Filtre à Air Shafer SX4068M  » — OE 165461783R cons=93
- Renault Talisman/filtres-air #2935 SKU-1781035188908-2014 « Filtre à Air Shafer SX4068  » — OE 165465812R cons=93
- Renault Talisman/filtres-air #3321 SKU-1781035188908-2400 « Filtre à Air Shafer SX4068MNB  » — OE 165465812R cons=93
- Renault Talisman/filtres-air #3725 SKU-1781035188908-2804 « Filtre à Air Shafer SX4068NB  » — OE 165465812R cons=93
- Renault Talisman/plaquettes-de-frein #104 0252482015 « Jeu de plaquettes de frein, fr » — OE 440604694R cons=93,139,36,4260,694
- Renault Talisman/plaquettes-de-frein #131 0986494978 « Jeu de plaquettes de frein BOS » — OE 440608061R cons=93,139,80
- Renault Talisman/plaquettes-de-frein #4694 P68063 « Jeu de plaquettes de frein BRE » — OE 440602070R cons=93,139
- Renault Talisman/plaquettes-de-frein #809 2471001 « Jeu de plaquettes de frein TEX » — OE 8660000764 cons=93
- Renault Talisman/plaquettes-de-frein #818 2521201 « Jeu de plaquettes de frein TEX » — OE 44060HA00C cons=80
- Renault Talisman/plaquettes-de-frein #4636 GDB2086 « Jeu de plaquettes de frein TRW » — OE 440601689R cons=93
- Renault Talisman/plaquettes-de-frein #880 GDB1330 « Jeu de plaquettes de frein TRW » — OE 440603530R cons=139,93
- Renault Talisman/composants-et-courroie-accessoire #230 529000910 « Kit de courroie d'accessoire I » — OE 8200243021 cons=93
- Renault Talisman/composants-et-courroie-accessoire #4933 529031710 « Kit de courroie d'accessoire I » — OE 8200725951D cons=93,139
- Renault Talisman/composants-et-courroie-accessoire #4841 529035510 « Kit de courroie d'accessoire I » — OE 8200725951D cons=93,139
- Renault Talisman/compresseur-de-climatisation #592 RTAK628 « Compresseur de climatisation A » — OE 926008209R cons=93
- Renault Talisman/compresseur-de-climatisation #437 320058 « Compresseur de climatisation N » — OE 926008209R cons=93
- Renault Talisman/compresseur-de-climatisation #439 890044 « Compresseur de climatisation N » — OE 8200939386 cons=93
- Renault Talisman/compresseur-de-climatisation #5033 32966 « Compresseur de climatisation N » — OE 2763000Q3K cons=80
- Trafic/filtres-air #1310 SKU-1781035188908-389 « Filtre à Air Shafer SX4068M  » — OE 6000619767 cons=35,2,64,799,80,84,93,117,255
- Trafic/filtres-air #2935 SKU-1781035188908-2014 « Filtre à Air Shafer SX4068  » — OE 165465812R cons=93
- Trafic/filtres-air #3321 SKU-1781035188908-2400 « Filtre à Air Shafer SX4068MNB  » — OE 165465812R cons=93
- Trafic/filtres-air #3725 SKU-1781035188908-2804 « Filtre à Air Shafer SX4068NB  » — OE 165465812R cons=93
- Trafic/plaquettes-de-frein #739 23099021 « Jeu de plaquettes de frein TEX » — OE 4106000QAE cons=80
- Trafic/composants-et-courroie-accessoire #4933 529031710 « Kit de courroie d'accessoire I » — OE 8200725951D cons=93,139
- Trafic/composants-et-courroie-accessoire #4841 529035510 « Kit de courroie d'accessoire I » — OE 8200725951D cons=93,139
- Trafic/composants-et-courroie-accessoire #760 529024710 « Kit de courroie d'accessoire I » — OE 117505337R cons=74,93,139,80
- Iveco Daily/filtres-air #571 AP0851 « Filtre à air FILTRON AP 085/1 » — OE 5801317097 cons=55
- Iveco Daily/filtres-air #594 33770 « Filtre à air FEBI BILSTEIN 337 » — OE 1903669 cons=55
- Iveco Daily/filtres-air #2786 SKU-1781035188908-1865 « Filtre à Air Shafer SX3603  » — OE 5801317097 cons=55
- Iveco Daily/plaquettes-de-frein #905 291920070300 « Jeu de plaquettes de frein BRE » — OE GDB1747 cons=55
- Iveco Daily/plaquettes-de-frein #2141 SKU-1781035188908-1220 « Plaquettes avant Shafer SB2912 » — OE 42561355 cons=55,2115,35
- Lexus RX/filtres-air #2042 SKU-1781035188908-1121 « Filtre à Air Shafer SX1612  » — OE 178010H010 cons=111,842
- Lexus RX/filtres-air #2697 SKU-1781035188908-1776 « Filtre à Air Shafer SX3773  » — OE 178010H010 cons=111,842
- Lexus RX/filtres-air #3439 SKU-1781035188908-2518 « Filtre à Air Shafer SX2634  » — OE 1780120050 cons=842,111
- Cayenne/plaquettes-de-frein #750 2433301 « Jeu de plaquettes de frein TEX » — OE JZW698151S cons=121
- Cayenne/composants-et-courroie-accessoire #260 KA85101 « Kit de courroie d'accessoire S » — OE 059903341E cons=253,5,104,106,121
- Classe M/filtres-air #3473 SKU-1781035188908-2552 « Filtre à аir Shafer SX51020  » — OE FA3061 cons=249,74
- Classe M/plaquettes-de-frein #4676 GDB1379 « Jeu de plaquettes de frein TRW » — OE A1634200420 cons=74,1138
- Classe M/composants-et-courroie-accessoire #260 KA85101 « Kit de courroie d'accessoire S » — OE A6112000370 cons=74
- Classe M/composants-et-courroie-accessoire #768 529011510 « Kit de courroie d'accessoire I » — OE 0129974892 cons=74
- Classe M/composants-et-courroie-accessoire #879 6PK2215 « Courroie trapézoïdale à nervur » — OE 0029935496 cons=74
- Classe M/composants-et-courroie-accessoire #878 529036110 « Kit de courroie d'accessoire I » — OE 0029935496 cons=74
- Classe M/compresseur-de-climatisation #4765 890717 « Compresseur de climatisation N » — OE 0008303002 cons=74
- Classe M/compresseur-de-climatisation #5034 890919 « Compresseur de climatisation N » — OE A0008301301 cons=74
- Classe M/compresseur-de-climatisation #680 32860 « Compresseur de climatisation N » — OE 0032309011 cons=74
- Sprinter Châssis/filtres-air #220 SKU-1778850987979 « Filtre à air FEBI BILSTEIN 348 » — OE A0000902651 cons=74,2164
- Sprinter Châssis/filtres-air #3079 SKU-1781035188908-2158 « Filtre à аir Shafer SX511M  » — OE A6900947004 cons=74,2164
- Sprinter Châssis/filtres-air #1502 SKU-1781035188908-581 « Filtre à аir Shafer SX511MNB  » — OE A6900947004 cons=74,2164
- Sprinter Châssis/filtres-air #2197 SKU-1781035188908-1276 « Filtre à аir Shafer SX511/1  » — OE A6900947004 cons=74,2164
- Sprinter Châssis/filtres-air #385 E821L « Filtre à air HENGST FILTER E82 » — OE 0000902651 cons=74,2488
- Sprinter Châssis/filtres-air #2113 SKU-1781035188908-1192 « Filtre à Air Shafer SX1845MNB  » — OE A0000905001 cons=74
- Sprinter Châssis/filtres-air #4931 LX1845 « Filtre à air KNECHT LX 1845 » — OE 0000902651 cons=74,2488
- Sprinter Châssis/filtres-air #2895 SKU-1781035188908-1974 « Filtre à Air Shafer SX1845NB  » — OE A0000905001 cons=74
- Sprinter Châssis/filtres-air #3468 SKU-1781035188908-2547 « Filtre à аir Shafer SX511NB » — OE A6900947004 cons=74,2164
- Sprinter Châssis/filtres-air #233 C43121 « Filtre à air MANN-FILTER C 431 » — OE 0000902651 cons=74,2488
- Sprinter Châssis/filtres-air #2382 SKU-1781035188908-1461 « Filtre à Air Shafer SX1845  » — OE A0000905001 cons=74
- Sprinter Châssis/filtres-air #2148 SKU-1781035188908-1227 « Filtre à Air Shafer SX1845M  » — OE A0000905001 cons=74
- Sprinter Châssis/plaquettes-de-frein #294 13046047062 « Jeu de garnitures de frein ATE » — OE A9104207300 cons=74
- Sprinter Châssis/plaquettes-de-frein #581 2074701 « Jeu de plaquettes de frein TEX » — OE 9104207300 cons=74
- Sprinter Châssis/plaquettes-de-frein #295 13046048262 « Jeu de plaquettes de frein ATE » — OE 0054202120 cons=74
- Sprinter Châssis/plaquettes-de-frein #756 GDB1696 « Jeu de plaquettes de frein TRW » — OE A0044206820 cons=74
- Sprinter Châssis/plaquettes-de-frein #757 FVR1779 « Jeu de plaquettes de frein FER » — OE A0044208120 cons=74,121
- Sprinter Châssis/plaquettes-de-frein #797 GDB1698 « Jeu de plaquettes de frein TRW » — OE 0054202120 cons=74
- Sprinter Châssis/plaquettes-de-frein #813 2486901 « Jeu de plaquettes de frein TEX » — OE 41060HG00C cons=74
- Sprinter Châssis/plaquettes-de-frein #891 13046048772 « Jeu de plaquettes de frein ATE » — OE A9104204000 cons=74
- Sprinter Châssis/plaquettes-de-frein #905 291920070300 « Jeu de plaquettes de frein BRE » — OE 0054202120 cons=74
- Sprinter Châssis/plaquettes-de-frein #2972 SKU-1781035188908-2051 « Plaquettes avant Shafer SB2919 » — OE A0054202120 cons=74
- Sprinter Châssis/plaquettes-de-frein #902 2919202 « Jeu de plaquettes de frein TEX » — OE A9104204000 cons=74
- Sprinter Châssis/composants-et-courroie-accessoire #260 KA85101 « Kit de courroie d'accessoire S » — OE 078903137K cons=5,121,253,74
- Sprinter Châssis/composants-et-courroie-accessoire #768 529011510 « Kit de courroie d'accessoire I » — OE 0129974892 cons=74
- Sprinter Châssis/composants-et-courroie-accessoire #878 529036110 « Kit de courroie d'accessoire I » — OE 0029935496 cons=74
- Sprinter Châssis/compresseur-de-climatisation #4765 890717 « Compresseur de climatisation N » — OE 0008303002 cons=74
- Sprinter Châssis/compresseur-de-climatisation #5031 32104 « Compresseur de climatisation N » — OE 8D0260805B cons=253,121,5,138,20,16,74,106,45,99,882,84,55,29
- Sprinter Châssis/compresseur-de-climatisation #5034 890919 « Compresseur de climatisation N » — OE A0008301301 cons=74
- Sprinter Châssis/compresseur-de-climatisation #680 32860 « Compresseur de climatisation N » — OE 0032309011 cons=74

### FP résiduels ajoutés par R2 (IAM_XREF, non lié)
- DS5/filtres-air #3173 SKU-1781035188908-2252 « Filtre à Air Shafer SX2681 » — IAM A63520
- DS5/filtres-huiles #298 170079 « Filtre à huile FEBI BILSTEIN 1 » — IAM R2684P
- DS5/filtres-huiles #4729 71151x « Filtre à huile MANN-FILTER HU  » — IAM HU71151X
- DS5/filtres-huiles #3786 SKU-1781035188908-2865 « Filtre à huile Shafer FOE193  » — IAM FT38074
- Cayenne/filtres-air #1749 SKU-1781035188908-828 « Filtre à air Shafer SX3987 » — IAM A1792
- Cayenne/filtres-air #876 32138 « Filtre à air FEBI 32138 » — IAM 8A0005
- Cayenne/filtres-air #148 101647 « Filtre à air FEBI BILSTEIN 101 » — IAM A1792
- Mégane/filtres-air #2108 SKU-1781035188908-1187 « Filtre à аir Shafer SX809NP  » — IAM A181
- Mégane/filtres-air #1225 SKU-1781035188908-304 « Filtre à Air Shafer SX2049/4  » — IAM A2562
- Mégane/filtres-air #3325 SKU-1781035188908-2404 « Filtre à air Shafer SX684 » — IAM AF1905
- Mégane/filtres-air #1511 SKU-1781035188908-590 « Filtre à аir Shafer SX809  » — IAM A181
- Mégane/filtres-huiles #1056 SKU-1781035188908-135 « Filtre à huile Shafer FOM217  » — IAM FL1307
- Mégane/filtres-huiles #3621 SKU-1781035188908-2700 « Filtre à huile Shafer FOM216  » — IAM FL1307
- Transit/filtres-huiles #843 W7054 « Filtre à huile MANN-FILTER W 7 » — IAM SP1422
- Transit/filtres-carburant #2459 SKU-1781035188908-1538 « Filtre à carburant Shafer FE39 » — IAM 2100840SX
- Audi A4/filtres-air #242 27024 « Filtre à air FEBI BILSTEIN 270 » — IAM F205701
- Audi A4/filtres-air #2179 SKU-1781035188908-1258 « Filtre à Air Shafer SX1883NB » — IAM A1292
- Audi A4/filtres-air #3677 SKU-1781035188908-2756 « Filtre à аir Shafer SX823 » — IAM F205701
- Audi A4/filtres-air #3118 SKU-1781035188908-2197 « Filtre à Air Shafer SX1883  » — IAM A1292
- Volvo V40/filtres-air #1225 SKU-1781035188908-304 « Filtre à Air Shafer SX2049/4  » — IAM A1802
- Hyundai Tucson/filtres-air #342 36042 « Filtre à air FEBI BILSTEIN 360 » — IAM A2624
- Hyundai Tucson/filtres-air #2211 SKU-1781035188908-1290 « Filtre à аir Shafer SX4411  » — IAM A2624
- Hyundai Tucson/filtres-air #1857 SKU-1781035188908-936 « Filtre à Air Shafer SX1573NB  » — IAM A2624
- Hyundai Tucson/filtres-air #3293 SKU-1781035188908-2372 « Filtre à Air Shafer SX1573  » — IAM A2624
- Renault Talisman/filtres-air #2108 SKU-1781035188908-1187 « Filtre à аir Shafer SX809NP  » — IAM A181
- Renault Talisman/filtres-air #1225 SKU-1781035188908-304 « Filtre à Air Shafer SX2049/4  » — IAM A2562
- Renault Talisman/filtres-air #3325 SKU-1781035188908-2404 « Filtre à air Shafer SX684 » — IAM AF1905
- Renault Talisman/filtres-air #1511 SKU-1781035188908-590 « Filtre à аir Shafer SX809  » — IAM A181
- Trafic/filtres-air #2235 SKU-1781035188908-1314 « Filtre à Air Shafer SX4143  » — IAM CAF101239P
- Iveco Daily/plaquettes-de-frein #901 LP1717 « Jeu de plaquettes de frein DEL » — IAM BP363
- Iveco Daily/plaquettes-de-frein #2972 SKU-1781035188908-2051 « Plaquettes avant Shafer SB2919 » — IAM 1256000SX
- Iveco Daily/plaquettes-de-frein #902 2919202 « Jeu de plaquettes de frein TEX » — IAM BBP2021
- Classe M/filtres-air #287 170426 « Filtre à air FEBI BILSTEIN 170 » — IAM A3041
- Classe M/filtres-air #1577 SKU-1781035188908-656 « Filtre à Air Shafer SX1570  » — IAM A1125
- Classe M/filtres-air #3097 SKU-1781035188908-2176 « Filtre à air Shafer SX10832 -  » — IAM A3041
- Sprinter Châssis/filtres-air #602 E659L « Filtre à air HENGST FILTER E65 » — IAM A470
- Sprinter Châssis/filtres-air #1707 SKU-1781035188908-786 « Filtre à Air Shafer SX2992  » — IAM A1029
- Sprinter Châssis/filtres-air #2525 SKU-1781035188908-1604 « Filtre à Air Shafer SX4392  » — IAM A1398

### Détail : DS5 / compresseur-de-climatisation (groupe PSA)
| Pièce | Réf | R0 | R1 | R2 | Déclencheur |
|---|---|---|---|---|---|
| Compresseur de climatisation NRF 3 | 326821 |  | ✓ | ✓ | OE 9670022580→21 |
| NRF 32921 Compresseur de clim | 32921 |  | ✓ | ✓ | OE 9828685080→21,804,88 |
| Compresseur de climatisation NRF 3 | 32966 |  | ✓ | ✓ | OE 4421833→84 |
| Compresseur de climatisation NRF 3 | 32427 |  | ✓ | ✓ | OE 1854190→84 |
| 10-80002-SX STELLOX air conditione | 1080002SX |  |  |  | — |
| Compresseur de climatisation AVA R | RTAK628 |  |  |  | — |
| Compresseur de climatisation NRF 3 | 320024 |  |  |  | — |
| Compresseur de climatisation NRF 3 | 32936 |  |  |  | — |
| Compresseur de climatisation NRF 3 | 32214 |  |  |  | — |
| Compresseur de climatisation NISSE | 890632 |  |  |  | — |
| Compresseur de climatisation NRF 3 | 320058 |  |  |  | — |
| Compresseur de climatisation NISSE | 890044 |  |  |  | — |
| Compresseur de climatisation NISSE | 89574 |  |  |  | — |
| Compresseur de climatisation NISSE | 890717 |  |  |  | — |
| Compresseur de climatisation NRF 3 | 32104 |  |  |  | — |
| Compresseur de climatisation NISSE | 890919 |  |  |  | — |
| Compresseur de climatisation NRF K | 32816 |  |  |  | — |
| Compresseur de climatisation NRF 3 | 32148 |  |  |  | — |
| Compresseur de climatisation NRF 3 | 32263 |  |  |  | — |
| Compresseur de climatisation NRF K | 32860 |  |  |  | — |

### Détail : Vivaro / composants-et-courroie-accessoire (groupe PSA+GM)
| Pièce | Réf | R0 | R1 | R2 | Déclencheur |
|---|---|---|---|---|---|
| Kit de courroie d'accessoire INA 5 | 529031710 |  | ✓ | ✓ | OE 8200725951→80,93,139,84 |
| Kit de courroie d'accessoire INA 5 | 529035510 |  | ✓ | ✓ | OE 8200725951→80,93,139,84 |
| Kit de courroie d'accessoire INA 5 | 529024710 | ✓ | ✓ | ✓ | OE 8200725951→80,93,139,84 |
| Jeu de joints-soufflets, direction | 841025830 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529010510 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529050010 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529000910 |  |  |  | — |
| Kit de courroie d'accessoire SKF V | 36222 |  |  |  | — |
| Kit de courroie d'accessoire SNR K | KA85101 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529033510 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529058610 |  |  |  | — |
| Galet tendeur, courroie d'accessoi | 534033710 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529029110 |  |  |  | — |
| Courroie trapézoïdale à nervures C | 6PK2100 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529052120 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529011510 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529054810 |  |  |  | — |
| Courroie trapézoïdale à nervures C | 6PK2215 |  |  |  | — |
| FEBI BILSTEIN 31975 Poulie, tendeu | 31975 |  |  |  | — |
| GATES Micro-V Kit K076PK1245 Jeu d | K076PK1245 |  |  |  | — |
| Courroie trapézoïdale à nervures C | 4PK922 |  |  |  | — |
| Courroie trapézoïdale à nervures C | 4PK860 |  |  |  | — |
| CAFFARO 500375 Poulie, tendeur de  | 500375 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529047510 |  |  |  | — |
| Kit de courroie d'accessoire DAYCO | KPV504 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529051010 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529016710 |  |  |  | — |
| Courroie trapézoïdale à nervures C | 3PK762 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529041910 |  |  |  | — |
| 3PK576SF | Courroie trapézoïdale à nervures GATES 3PK576SF |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529036110 |  |  |  | — |
| Galet enrouleur de courroie d'acce | 532067110 |  |  |  | — |
| Galet enrouleur de courroie d'acce | 532010810 |  |  |  | — |
| Kit de courroie d'accessoire INA 5 | 529053810 |  |  |  | — |


---

## PARTIE C — Synthèse décisionnelle

### Tableau final
| Règle | Affichés | FP résiduels (linkage=0, strict) | Combos vides /66 | Couverture Shafer |
|---|---|---|---|---|
| **R0** (LINKED seul) | 61 | **0** | **33 (50 %)** | très faible |
| **R1** (+OE_BRAND groupe) | 239 | 177* | 18 (27 %) | partielle (OE ~10 % des crossCodes Shafer) |
| **R2** (+IAM_XREF) | 277 | 215* | 18 (27 %) | **78 SKU Shafer** (IAM = 88 % des crossCodes Shafer) |

\* **Le « FP résiduel » est un plancher strict, pas un vrai taux de FP.** Il compte tout produit affiché
dont le n° d'article n'est pas lié au kType par `searchType=0`. Or l'inspection des 177/215 montre qu'ils
sont **massivement des équivalents OE de la MÊME marque constructeur** (filtre à OE Renault sur une Renault,
OE Ford sur une Ford, OE Citroën sur une Citroën) ou des **cross-refs IAM vers un article réellement lié** —
donc très probablement **compatibles**, mais non confirmés par le linkage per-kType (décalage OE/kType
confirmé par TecAlliance). Ce ne sont pas des coïncidences cross-marques.

### Lecture des cas-clés
- **DS5 compresseur** : R0=0 → R1=**4** (sur 20). R1 élimine 16 compresseurs (NISSENS/STELLOX/AVA + NRF hors
  PSA) car leurs OE ne sont pas du groupe PSA. Les 4 restants matchent via OE Citroën/PSA (326821→OE Citroën,
  probablement compatibles) — dont 2 via OE **Opel** (32966/32427), artefact du regroupement Opel∈PSA
  (voir limite ci-dessous). R2 n'ajoute rien (R2=R1) → l'IAM ne pollue PAS cette catégorie sensible.
- **Vivaro courroies** : R0=1 → R1=**3**. Les 2 kits INA ajoutés matchent l'OE **Renault** 8200725951 (le
  Vivaro B est un Trafic rebadgé) → compatibles. R2=R1 (pas de pollution IAM).
- **Filtres (Mégane/Transit/Cayenne…)** : R1 récupère massivement les filtres via OE même-marque ; R2 ajoute
  la couverture **Shafer** via IAM_XREF (ex. filtres Shafer cross-référant un article filtre réellement lié).
  Les ajouts R2 sont **concentrés sur les filtres** (≈90 % des 38), là où le client se plaignait de pièces
  manquantes, et **quasi nuls sur compresseur/courroie**.

### Limites méthodo (à corriger avant bascule)
1. **Opel/Vauxhall ∈ PSA ET GM** : impossible de scinder par année via mfrId → un OE Opel « GM d'avant 2017 »
   compte comme PSA (2 faux positifs DS5 compresseur). Corriger par une règle d'année véhicule, ou exclure
   Opel du groupe PSA pour les kTypes < 2017.
2. **GENERAL MOTORS (mfrId 753)** apparaît en top-10 OE mais n'est dans aucun groupe (regex Opel/Vauxhall/
   Chevrolet uniquement) → quelques OE GM non crédités. À ajouter.
3. Combos vides sous R1/R2 (18) = **exotiques** (Piaggio, Aixam — correctement vides) + **vrais gaps
   catalogue** (Hyundai, Lexus, Volvo : ni OE ni IAM de notre stock ne cross-référencent ces véhicules) —
   pas un échec de règle.

### Verdict argumenté
- **R0 est inutilisable seul** : 50 % des recherches reviennent vides (dont DS5/filtre-carburant, Transit
  filtres) — c'est exactement la plainte « pièces manquantes ».
- **R1 est la base binaire correcte** : il récupère les équivalents OE de même marque (haute fiabilité pour
  les filtres/courroies) et **coupe à la racine les FP cross-marques** (compresseurs 19→4, la vraie pollution
  multi-fit). Les « FP » restants sont surtout des équivalents OE légitimes.
- **R2 ajoute la couverture Shafer** (73 % du stock, 88 % IAM) **sans polluer les catégories sensibles**
  (R2=R1 sur compresseur/courroie) : ses ajouts sont concentrés sur les filtres, contraints à un article
  **réellement lié** au véhicule.

**Recommandation : bascule HYBRIDE**
- **R1 pour les catégories sensibles multi-fit** (compresseur, courroie/distribution/accessoire, freinage) :
  l'OE même-marque suffit, l'IAM n'apporte rien et éviterait tout risque de sur-affichage same-type.
- **R2 (R1 ∪ IAM_XREF) pour les filtres** (et catégories à forte proportion Shafer) : gain de couverture
  réel là où le client se plaint, risque maîtrisé (IAM borné aux articles liés + exclusion réfs ≤6 num.).
- **Prérequis avant bascule** : (a) fix Opel/GM (points 1-2), (b) accepter que la bascule binaire **perd le
  filet « à vérifier »** du système 3 niveaux actuel — un R1/R2 affiche en « compatible ferme » des
  équivalents non confirmés par linkage. Si ce risque est refusé, **garder le 3 niveaux** (V2) reste plus sûr :
  R1→« Compatible », le reste→« à vérifier ».

_STOP — rapport uniquement. Aucune modification d'engine.ts. Décision humaine requise avant bascule._
