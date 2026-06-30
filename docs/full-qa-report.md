# Rapport QA exhaustif — validation pré-livraison Andrij — 2026-06-30

## Résumé exécutif

- **Combinaisons testées (kType × catégorie)** : 1040 — 337 avec résultats, 703 vides
- **kTypes testés** : 20 → 32870/L/749f, 119579/L/719f, 29747/P/367f, 15965/L/756f, 59067/V/816f, 106635/V/805f, 128181/V/725f, 117840/V/604f, 15644/L/656f, 23383/V/752f, 20418/P/233f, 31537/V/695f, 11200/L/373f, 7069/V/643f, 136030/L/621f, 132326/V/592f, 3741/V/677f, 733/V/697f, 132955/V/99f, 108006/V/694f
- **Catégories en stock testées** : 91 (fort stock >10 : 26 ; faible stock 1-10 : 65)
- **Slot premium** : 132326 — AUDI AUDI A6 C8 Avant (4A5) (cache ×1)

> **Libellés véhicules** : les noms sont ceux du brief (indicatifs) ; le **numéro de kType fait foi**.
> La validation live a relevé des écarts avec TecDoc sur certains kTypes du brief (ex : 7069 → moteur
> BMW M51, 11200 → moteur « 19 DJ » / type L) — sans incidence sur les findings, basés sur le kType réel.

> **Confiance** : un finding est *fiable* quand la catégorie a un nodeId résolu (oemSet ciblé,
> complet). Quand le nodeId est vide, la route fait un *fetch global* (assemblyGroupNodeIds=undefined)
> souvent **tronqué à 1000 articles** → oemSet incomplet et non déterministe : ces findings sont
> *structurels* (limitation connue, cf. `lib/oem-match.ts`), pas des bugs de scoring.

| Verdict | Fiable (nodeId) | Structurel (fetch global tronqué) |
|---|---|---|
| 🔴 Faux positifs AVÉRÉS | **29** | 0 |
| 🔴 Faux négatifs | **0** | 0 |
| 🔴 Bugs 0-résultat (match ignoré) | **0** | 0 |

| Autres indicateurs | Compte |
|---|---|
| 🟡 Suspects FP non confirmés | 636 |
| 🟡 Override 'incompatible' avec match (à auditer) | 2 |
| 🟢 Gaps catalogue légitimes | 703 (91 slugs) |
| 🟢 Catégories 100% propres / testées | 85 / 91 |

## Faux positifs (PRIORITÉ CRITIQUE)

### Fiables (catégorie à nodeId résolu) — à corriger

| Slug | kType | Produit | SKU | NodeIds | Réfs matchées (provenance) | Preuve genericArticle |
|---|---|---|---|---|---|---|
| bras-de-suspension-et-composants-associs | 59067 (VW Golf VII 1.6 TDI (VW)) | 42 | 57-00237A-SX | 100208 | 8K0407505R:oem | nRefs=1 refs=[8K0407505R] source=[Jeu de bras, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 59067 (VW Golf VII 1.6 TDI (VW)) | 73 | 5702339SX | 100208 | 5N0407152:oem | nRefs=1 refs=[5N0407152] source=[Suspension, bras de liaison / Bras de liaison, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 59067 (VW Golf VII 1.6 TDI (VW)) | 76 | 5702342SX | 100208 | 5N0407151:oem | nRefs=1 refs=[5N0407151] source=[Suspension, bras de liaison / Bras de liaison, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 106635 (VW Passat B8 2.0 TDI (VW)) | 73 | 5702339SX | 100208 | 5N0407152:oem | nRefs=1 refs=[5N0407152] source=[Suspension, bras de liaison / Bras de liaison, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 106635 (VW Passat B8 2.0 TDI (VW)) | 76 | 5702342SX | 100208 | 5N0407151:oem | nRefs=1 refs=[5N0407151] source=[Suspension, bras de liaison / Bras de liaison, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 128181 (VW Arteon 2.0 TSI (VW)) | 73 | 5702339SX | 100208 | 5N0407152:oem | nRefs=1 refs=[5N0407152] source=[Suspension, bras de liaison / Bras de liaison, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 128181 (VW Arteon 2.0 TSI (VW)) | 76 | 5702342SX | 100208 | 5N0407151:oem | nRefs=1 refs=[5N0407151] source=[Suspension, bras de liaison / Bras de liaison, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 132326 (AUDI AUDI A6 C8 Avant (4A5) (premium, slot brief, cache ×1)) | 278 | 5703639SX | 100208 | 4F0407151A:oem 4F0407151:oem | nRefs=2 refs=[4F0407151A,4F0407151] source=[Suspension, bras de liaison] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 32870 (Mercedes Sprinter 216 CDI B906 (LCV)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 15965 (Mercedes Sprinter 3,5t Fourgon B906 (LCV variante)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 59067 (VW Golf VII 1.6 TDI (VW)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction / Joint-soufflet, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 106635 (VW Passat B8 2.0 TDI (VW)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction / Joint-soufflet, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 128181 (VW Arteon 2.0 TSI (VW)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction / Joint-soufflet, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 23383 (Peugeot 308 I (FR)) | 82 | 5500388SX | 100199,100012,100594,100591 | 3812F4:oem | nRefs=1 refs=[3812F4] source=[Rotule de direction intérieure, barre de connexion / Kit de barres de connexion] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 31537 (Renault Mégane III Grandtour (FR)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction / Joint-soufflet, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 32870 (Mercedes Sprinter 216 CDI B906 (LCV)) | 4913 | 3774001 | 100573,100210 | 2D0411041A:oem 9013230285:oem | nRefs=2 refs=[2D0411041A,9013230285] source=[Coussinet de palier, stabilisateur / Suspension, stabilisateur] | article TecDoc=2 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 119579 (Mercedes Sprinter 219 CDI (réf freeze, LCV)) | 4913 | 3774001 | 100573,100210 | 2D0411041A:oem 9013230285:oem | nRefs=2 refs=[2D0411041A,9013230285] source=[Suspension, stabilisateur] | article TecDoc=2 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 15965 (Mercedes Sprinter 3,5t Fourgon B906 (LCV variante)) | 4913 | 3774001 | 100573,100210 | 2D0411041A:oem 9013230285:oem | nRefs=2 refs=[2D0411041A,9013230285] source=[Coussinet de palier, stabilisateur / Suspension, stabilisateur] | article TecDoc=2 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 117840 (Renault Talisman LP_ 1.6 dCi (FR)) | 4717 | 19397 | 100573,100210 | 508778:oem | nRefs=1 refs=[508778] source=[Entretoise/tige, stabilisateur] | article TecDoc=8 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 31537 (Renault Mégane III Grandtour (FR)) | 4717 | 19397 | 100573,100210 | 508778:oem | nRefs=1 refs=[508778] source=[Entretoise/tige, stabilisateur] | article TecDoc=8 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 7069 (Audi A4 B8 2.0 TDI (premium)) | 4911 | 2580101 | 100573,100210 | 2D0411052:oem | nRefs=1 refs=[2D0411052] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 132326 (AUDI AUDI A6 C8 Avant (4A5) (premium, slot brief, cache ×1)) | 4717 | 19397 | 100573,100210 | 9809045780:oem | nRefs=1 refs=[9809045780] source=[Entretoise/tige, stabilisateur] | article TecDoc=8 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 3741 (PEUGEOT PEUGEOT 306 Berline bicorps trois ou cinq portes (7A, 7C, N3, N5) (cache top ×1)) | 4827 | 818048110 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 3741 (PEUGEOT PEUGEOT 306 Berline bicorps trois ou cinq portes (7A, 7C, N3, N5) (cache top ×1)) | 4845 | 38822 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=7 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 733 (PEUGEOT PEUGEOT 508 I (8D_) (cache top ×1)) | 5025 | 4324901 | 100573,100210 | 517857:oem 9670239580:oem | nRefs=2 refs=[517857,9670239580] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| joints-rotule-et-composants-associs | 23383 (Peugeot 308 I (FR)) | 60 | 5210085SX | 100581 | 9803434080:oem 3637430:oem | nRefs=2 refs=[9803434080,3637430] source=[Rotule de suspension] | article TecDoc=1 mais lié kType=0 → NON compatible |
| cardan | 59067 (VW Golf VII 1.6 TDI (VW)) | 425 | 1582082SX | 100062,100805,100703 | 1K0407272EK:oem 1K0407272RR:oem | nRefs=2 refs=[1K0407272EK,1K0407272RR] source=[Arbre de transmission] | article TecDoc=1 mais lié kType=0 → NON compatible |
| culbuteur | 32870 (Mercedes Sprinter 216 CDI B906 (LCV)) | 5017 | 422010710 | 100424 | SU001A3049:oem | nRefs=1 refs=[SU001A3049] source=[Poussoir de soupape] | article TecDoc=1 mais lié kType=0 → NON compatible |
| culbuteur | 119579 (Mercedes Sprinter 219 CDI (réf freeze, LCV)) | 5017 | 422010710 | 100424 | SU001A3049:oem | nRefs=1 refs=[SU001A3049] source=[Poussoir de soupape] | article TecDoc=1 mais lié kType=0 → NON compatible |

## Faux négatifs (PRIORITÉ CRITIQUE)

### Fiables (catégorie à nodeId résolu) — à corriger

_Aucun faux négatif : tout produit en stock dont une réf ∈ oemSet est bien affiché (hors override 'incompatible' explicite)._

## Bugs 0-résultat (match ignoré — CRITIQUE)

_Aucun : chaque « 0 résultat » correspond à un gap catalogue légitime (aucune réf stock dans l'oemSet TecDoc)._

## Overrides 'incompatible' qui masquent un match OEM (à auditer)

Masquage volontaire — vérifier que l'override reste justifié (sinon faux négatif latent).

| Slug | kType | Produit | SKU | Réfs ∈ oemSet |
|---|---|---|---|---|
| compresseur-de-climatisation | 136030 | 438 | 320024 | 926009307R,926001268R |
| compresseur-de-climatisation | 136030 | 4765 | 890717 | 0008303002,A0008306700,0008303902,0008304002,A0008303902,0008306700,A0008303002,A0008304002 |

## Suspects faux-positif NON confirmés (transparence, pas d'action)

Produits affichés via une réf OE partagée (pas leur n° d'article fournisseur) mais RÉFUTÉS
comme faux positif par au moins un critère : ≥3 réfs OE partagées (compatibilité réelle), OU
même type de pièce que l'article-source TecDoc, OU n° d'article lié au véhicule (searchType=0).
Match jugé réel (cf. cas INA 530069931). Les cas « non tranchés » (réf produit absente de
TecDoc) figurent aussi ici — à vérifier manuellement si besoin.

| Slug | kType | Produit | SKU | Réfs (provenance) |
|---|---|---|---|---|
| filtres-air | 15965 | 3079 | SKU-1781035188908-2158 | 0030947504:oem |
| filtres-air | 15965 | 1502 | SKU-1781035188908-581 | 0030947504:oem |
| filtres-air | 15965 | 2197 | SKU-1781035188908-1276 | 0030947504:oem |
| filtres-air | 15965 | 3468 | SKU-1781035188908-2547 | 0030947504:oem |
| filtres-air | 59067 | 220 | SKU-1778850987979 | 68013676AA:oem A0000902651:oem 0000903751:oem 0000902651:oem A0000903751:oem 2E0129620D:oem 2E0129620B:oem |
| filtres-air | 59067 | 385 | E821L | 68013676AA:oem 0000902651:oem A0000902651:oem A0000903751:oem 0000903751:oem 2E0129620D:oem 2E0129620B:oem |
| filtres-air | 59067 | 1704 | SKU-1781035188908-783 | 5QM129620B:oem |
| filtres-air | 59067 | 4931 | LX1845 | 2E0129620B:oem 2E0129620D:oem 68013676AA:oem 0000902651:oem 0000903751:oem 0000905001:oem 902651:oem 903751:oem A0000902651:oem A0000903751:oem A0000905001:oem A9065280300:oem |
| filtres-air | 59067 | 233 | C43121 | 0000902651:oem 0000903751:oem A0000902651:oem A0000903751:oem 2E0129620B:oem 2E0129620D:oem |
| filtres-air | 106635 | 1704 | SKU-1781035188908-783 | 5QM129620B:oem |
| filtres-air | 128181 | 1704 | SKU-1781035188908-783 | 5QM129620B:oem |
| filtres-air | 15644 | 242 | 27024 | 13712246997:oem PHE100500:oem LR007478:oem PHE100500L:oem |
| filtres-air | 15644 | 848 | LX823 | 13712246997:oem LR007478:oem PHE100500:oem PHE100500L:oem GFE2421:oem |
| filtres-air | 15644 | 971 | SKU-1781035188908-50 | 1S719601AB:oem 1S719601AA:oem |
| filtres-air | 15644 | 3677 | SKU-1781035188908-2756 | GFE2421:oem PHE100500:oem LR007478:oem PHE100500L:oem 13712246997:oem |
| filtres-air | 23383 | 1664 | SKU-1781035188908-743 | 1444FG:oem |
| filtres-air | 23383 | 602 | E659L | RF4F13Z40:oem RF2A13Z40:oem RF2A13Z409A:oem RF4F13Z409A:oem RF2A13Z40A:oem |
| filtres-air | 23383 | 3524 | SKU-1781035188908-2603 | 281131R100:oem |
| filtres-air | 31537 | 174 | 107277 | 4150940304:oem A4150940304:oem 4150940100:oem 1654600Q4D:oem 8200788425:oem 165462862R:oem 165465647R:oem 165469029R:oem |
| filtres-air | 11200 | 3410 | SKU-1781035188908-2489 | 1500267:oem |
| filtres-air | 3741 | 220 | SKU-1778850987979 | 68013676AA:oem A0000902651:oem 0000903751:oem 0000902651:oem A0000903751:oem 2E0129620D:oem 2E0129620B:oem |
| filtres-air | 3741 | 385 | E821L | 68013676AA:oem 0000902651:oem A0000902651:oem A0000903751:oem 0000903751:oem 2E0129620D:oem 2E0129620B:oem |
| filtres-air | 3741 | 4931 | LX1845 | 2E0129620B:oem 2E0129620D:oem 68013676AA:oem 0000902651:oem 0000903751:oem 0000905001:oem 902651:oem 903751:oem A0000902651:oem A0000903751:oem A0000905001:oem A9065280300:oem |
| filtres-air | 3741 | 2795 | SKU-1781035188908-1874 | 6460940004:oem |
| filtres-air | 3741 | 233 | C43121 | 0000902651:oem 0000903751:oem A0000902651:oem A0000903751:oem 2E0129620B:oem 2E0129620D:oem |
| filtres-air | 733 | 375 | C36030 | 9670503380:oem |
| filtres-air | 733 | 2826 | SKU-1781035188908-1905 | 9678335980:oem |
| filtre-d-habitacle | 32870 | 356 | 39048 | 5Q0819653:oem 5Q0819669:oem 65619100002:oem JZW819653G:oem |
| filtre-d-habitacle | 32870 | 337 | 48465 | 5Q0819644A:oem 5Q0819644:oem |
| filtre-d-habitacle | 32870 | 658 | LAK888 | JZW819653G:oem 5Q0819669:oem 5Q0819653:oem 65619100002:oem 5Q0819644A:oem |
| filtre-d-habitacle | 32870 | 1819 | SKU-1781035188908-898 | 2E0819638:oem |
| filtre-d-habitacle | 119579 | 1819 | SKU-1781035188908-898 | 2E0819638:oem |
| filtre-d-habitacle | 29747 | 400 | 22284 | 4F0819439B:oem |
| filtre-d-habitacle | 29747 | 1720 | SKU-1781035188908-799 | 0897400820:oem 8713902070:oem 72880XA00A:oem |
| filtre-d-habitacle | 29747 | 2889 | SKU-1781035188908-1968 | 9586061M00000:oem |
| filtre-d-habitacle | 29747 | 3030 | SKU-1781035188908-2109 | 4F0819439B:oem |
| filtre-d-habitacle | 15965 | 1819 | SKU-1781035188908-898 | 2E0819638:oem |
| filtre-d-habitacle | 59067 | 371 | 48539 | 2789100Q0K:oem 272775114R:oem 272774812R:oem |
| filtre-d-habitacle | 106635 | 657 | LAK181 | 1K0819422:oem 1K0819422B:oem 1K1819653:oem 1K1819653A:oem 1K1819653B:oem 1K1819669:oem JZW819653B:oem 1K0819644:oem 1K0819644A:oem |
| filtre-d-habitacle | 117840 | 2901 | SKU-1781035188908-1980 | 27277EN000:oem |
| filtre-d-habitacle | 117840 | 3630 | SKU-1781035188908-2709 | 272778859R:oem |
| filtre-d-habitacle | 733 | 2469 | SKU-1781035188908-1548 | 13356914:oem |
| filtre-d-habitacle | 733 | 372 | 48540 | 272776811R:oem |
| filtre-d-habitacle | 733 | 403 | 44846 | 13356914:oem |
| filtre-d-habitacle | 733 | 395 | CUK 29 003-2 | 6447XG:oem 9801448180:oem 6000655015:oem 3638979:oem 95525903:oem 647993:oem 87139YZZ91:oem SU001A6185:oem SU001B1640:oem SU001B3559:oem |
| filtre-d-habitacle | 733 | 530 | CUK260142 | 1616959280:oem 9822326680:oem |
| filtre-d-habitacle | 733 | 634 | K1227A2X | 6447XG:oem 9801448180:oem 6000655015:oem 3638979:oem 95525903:oem 647993:oem 87139YZZ91:oem SU001A6185:oem SU001B1640:oem SU001B3559:oem |
| filtre-d-habitacle | 733 | 655 | LA1123 | 13356914:oem |
| filtre-d-habitacle | 733 | 658 | LAK888 | 5Q0819669:oem 5Q0819653:oem 65619100002:oem 5Q0819644A:oem |
| filtre-d-habitacle | 733 | 2712 | SKU-1781035188908-1791 | 272773488R:oem 272776811R:oem |
| filtre-d-habitacle | 733 | 903 | 48499 | 1616959280:oem 9822326680:oem |
| filtre-d-habitacle | 733 | 2810 | SKU-1781035188908-1889 | 272775DA2A:oem |
| filtre-d-habitacle | 733 | 1454 | SKU-1781035188908-533 | 13356914:oem |
| filtre-d-habitacle | 132955 | 2740 | SKU-1781035188908-1819 | X146:oem |
| filtre-d-habitacle | 132955 | 2820 | SKU-1781035188908-1899 | X118:oem |
| filtre-d-habitacle | 108006 | 361 | 36179 | 1668300118:oem A1668300118:oem |
| filtre-d-habitacle | 108006 | 514 | CUK260282 | A1668300018:oem 1668308200:oem 1668307201:oem A1668300318:oem 1668300318:oem A1668308200:oem A1668300118:oem 2928300000:oem 1668300018:oem A2928300000:oem 1668300118:oem A1668307201:oem |
| filtre-d-habitacle | 108006 | 661 | PURPC3034AG2 | A1668300118:oem 1668300118:oem |
| plaquettes-de-frein | 32870 | 4688 | LP3573 | 42576681:oem 500055657:oem |
| plaquettes-de-frein | 32870 | 294 | 13046047062 | A9104207300:oem |
| … | | | | (+576 lignes) |

## Gaps catalogue légitimes (0 résultat correct — pas d'action)

703 couples (kType × catégorie) où l'affichage de 0 produit est CORRECT : aucune
réf du stock de la catégorie n'apparaît dans l'oemSet TecDoc du véhicule. Slugs concernés (91) :

- filtres-air
- filtre-d-habitacle
- plaquettes-de-frein
- filtres-huiles
- filtres-carburant
- bras-de-suspension-et-composants-associs
- composants-de-direction
- barre-stabilisatrice-et-composants-associs
- injecteur
- composants-et-courroie-accessoire
- disques-de-frein
- lubrifiants-moteurs
- amortisseur
- courroie-de-distribution
- kit-de-vidange-d-huile-pour-transmission-automatique
- compresseur-de-climatisation
- joints-rotule-et-composants-associs
- joint-de-cache-culbuteurs
- support-moteur
- filtre-de-transmission-automatique
- capteurs-relais-units-de-commande
- joint
- composants-de-recirculation-des-gaz-d-chappement
- liquides-de-transmission
- etrier-de-frein
- moteur
- tmoin-d-usure-plaquette-de-frein
- batterie
- coupelle-d-amortisseur
- roulement-de-roue-et-moyeu-de-roue
- pompe-eau-et-composants
- arbres-de-transmission-et-diffrentiels
- liquide-de-refroidissement
- plaquettes-de-frein-de-stationnement
- cardan
- kit-de-rparation-trier-de-frein
- joint-d-tanchit-vilebrequin
- culbuteur
- capteur-abs
- botier-de-filtre-huile
- carter-de-distribution
- kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension
- joint-spi-diffrentiel
- dmarreur
- lave-glace
- thermostat-d-eau-et-botier-du-thermostat
- rcepteur-d-embrayage
- composants-d-embrayage
- vase-d-expansion-liquide-de-refroidissement
- soufflet-de-cardan
- kit-d-embrayage-et-volant-moteur
- nettoyant-frein
- composants-lectriques-de-la-climatisation
- composants-de-l-admission
- joint-d-tanchit-arbre-cames
- refroidisseur-d-huile
- adblue
- capteur-de-temprature-de-liquide-de-refroidissement-et-sonde-de-temprature-de-liquide-de-refroidissement
- silent-bloc-d-essieu
- courroie-refroidissement
- alternateur
- cble-de-frein-main
- poulie-d-alternateur-et-de-compresseur-de-climatisation
- condenseur-de-climatisation
- pompe-de-lave-glace
- joint-de-queue-de-soupape
- durite-de-refroidissement
- rsistance-pulseur-d-air-habitacle
- boulons-de-roue
- joints-de-collecteur-d-echappement
- intercooler
- 1-durite-de-turbo
- liquide-de-frein
- fluides-hydrauliques
- rservoirs-de-carburant-et-composants-associs
- nettoyant-plastique
- poulie-damper-vilebrequin
- dtendeur-de-climatisation
- pompe-lave-phare
- huile-pour-compresseur
- compresseur-de-suspension-pneumatique
- rservoir-de-liquide-de-direction-assiste
- vrin-de-capot
- botier-papillon
- collecteur-d-admission
- bouchons-de-vidange
- pompe-huile-et-ses-composants
- balai-d-essuie-glace
- dtendeur-systme-rampe-commune
- embrayage-magntique
- joint-de-turbo

## Catégories 100% propres sur tous les kTypes testés

85 catégories sans aucun faux positif / faux négatif / bug détecté :

- filtres-air
- filtre-d-habitacle
- plaquettes-de-frein
- filtres-huiles
- filtres-carburant
- injecteur
- composants-et-courroie-accessoire
- disques-de-frein
- lubrifiants-moteurs
- amortisseur
- courroie-de-distribution
- kit-de-vidange-d-huile-pour-transmission-automatique
- compresseur-de-climatisation
- joint-de-cache-culbuteurs
- support-moteur
- filtre-de-transmission-automatique
- capteurs-relais-units-de-commande
- joint
- composants-de-recirculation-des-gaz-d-chappement
- liquides-de-transmission
- etrier-de-frein
- moteur
- tmoin-d-usure-plaquette-de-frein
- batterie
- coupelle-d-amortisseur
- roulement-de-roue-et-moyeu-de-roue
- pompe-eau-et-composants
- arbres-de-transmission-et-diffrentiels
- liquide-de-refroidissement
- plaquettes-de-frein-de-stationnement
- kit-de-rparation-trier-de-frein
- joint-d-tanchit-vilebrequin
- capteur-abs
- botier-de-filtre-huile
- carter-de-distribution
- kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension
- joint-spi-diffrentiel
- dmarreur
- lave-glace
- thermostat-d-eau-et-botier-du-thermostat
- rcepteur-d-embrayage
- composants-d-embrayage
- vase-d-expansion-liquide-de-refroidissement
- soufflet-de-cardan
- kit-d-embrayage-et-volant-moteur
- nettoyant-frein
- composants-lectriques-de-la-climatisation
- composants-de-l-admission
- joint-d-tanchit-arbre-cames
- refroidisseur-d-huile
- adblue
- capteur-de-temprature-de-liquide-de-refroidissement-et-sonde-de-temprature-de-liquide-de-refroidissement
- silent-bloc-d-essieu
- courroie-refroidissement
- alternateur
- cble-de-frein-main
- poulie-d-alternateur-et-de-compresseur-de-climatisation
- condenseur-de-climatisation
- pompe-de-lave-glace
- joint-de-queue-de-soupape
- durite-de-refroidissement
- rsistance-pulseur-d-air-habitacle
- boulons-de-roue
- joints-de-collecteur-d-echappement
- intercooler
- 1-durite-de-turbo
- liquide-de-frein
- fluides-hydrauliques
- rservoirs-de-carburant-et-composants-associs
- nettoyant-plastique
- poulie-damper-vilebrequin
- dtendeur-de-climatisation
- pompe-lave-phare
- huile-pour-compresseur
- compresseur-de-suspension-pneumatique
- rservoir-de-liquide-de-direction-assiste
- vrin-de-capot
- botier-papillon
- collecteur-d-admission
- bouchons-de-vidange
- pompe-huile-et-ses-composants
- balai-d-essuie-glace
- dtendeur-systme-rampe-commune
- embrayage-magntique
- joint-de-turbo

## Analyse, cause racine & correctifs proposés

**Cause racine.** Chaque faux positif est un produit affiché parce que son `crossCode`
partage **1 ou 2 réfs OE** avec un article *multi-fit* présent dans le node de la catégorie,
alors que le **n° d'article du produit n'est PAS lié à ce véhicule** dans TecDoc (preuve :
`searchType=0` exact = l'article existe globalement mais 0 résultat filtré par kType, et la
réf OE partagée est bien liée au véhicule via *d'autres* articles). C'est la pollution
structurelle par sous-composants/articles multi-marques documentée dans `lib/oem-match.ts`.

**Caractère systémique.** 15 produits distincts sont concernés ; plusieurs
apparaissent sur **plusieurs véhicules** de l'échantillon → ils polluraient aussi d'autres
véhicules hors échantillon partageant la même réf OE. Détail par produit :

| Produit | SKU | Titre | #kTypes touchés | kTypes |
|---|---|---|---|---|
| 45 | 1417203SX | 14-17203-SX STELLOX steering rack boot !  | 6 | 32870, 15965, 59067, 106635, 128181, 31537 |
| 73 | 5702339SX | 57-02339-SX STELLOX front control arm !  | 3 | 59067, 106635, 128181 |
| 76 | 5702342SX | 57-02342-SX STELLOX front control arm !  | 3 | 59067, 106635, 128181 |
| 4913 | 3774001 | Silent bloc de barre stabilisatrice LEMFÖRDER 37 | 3 | 32870, 119579, 15965 |
| 4717 | 19397 | Biellette de barre stabilisatrice FEBI BILSTEIN  | 3 | 117840, 31537, 132326 |
| 5017 | 422010710 | Culbuteur, distribution INA 422 0107 10 | 2 | 32870, 119579 |
| 42 | 57-00237A-SX | 57-00237A-SX STELLOX front upper control arm | 1 | 59067 |
| 278 | 5703639SX | 57-03639-SX STELLOX front lower control arm  | 1 | 132326 |
| 82 | 5500388SX | 55-00388-SX STELLOX steering rod !  | 1 | 23383 |
| 4911 | 2580101 | Biellette de barre stabilisatrice LEMFÖRDER 2580 | 1 | 7069 |
| 4827 | 818048110 | Biellette de barre stabilisatrice FAG 818 0481 1 | 1 | 3741 |
| 4845 | 38822 | Biellette de barre stabilisatrice FEBI BILSTEIN  | 1 | 3741 |
| 5025 | 4324901 | Biellette de barre stabilisatrice LEMFÖRDER 4324 | 1 | 733 |
| 60 | 5210085SX | 52-10085-SX STELLOX ball joint !  | 1 | 23383 |
| 425 | 1582082SX | 158 2082-SX STELLOX drive  | 1 | 59067 |

**Correctif A — ciblé, immédiat, sûr (recommandé pour la livraison).**
`ProductKtypeOverride { status: 'incompatible' }` pour chaque couple (produit, kType) ci-dessous.
Précis, zéro risque de faux négatif. Limite : ne couvre que les couples testés (re-balayer
périodiquement, ou compléter via le mécanisme B). **NON appliqué — décision en attente.**

<details><summary>29 overrides incompatible proposés (productId × kType)</summary>

| productId | kTypeNumber | slug | réf(s) à l'origine du faux match |
|---|---|---|---|
| 42 | 59067 | bras-de-suspension-et-composants-associs | 8K0407505R |
| 73 | 59067 | bras-de-suspension-et-composants-associs | 5N0407152 |
| 76 | 59067 | bras-de-suspension-et-composants-associs | 5N0407151 |
| 73 | 106635 | bras-de-suspension-et-composants-associs | 5N0407152 |
| 76 | 106635 | bras-de-suspension-et-composants-associs | 5N0407151 |
| 73 | 128181 | bras-de-suspension-et-composants-associs | 5N0407152 |
| 76 | 128181 | bras-de-suspension-et-composants-associs | 5N0407151 |
| 278 | 132326 | bras-de-suspension-et-composants-associs | 4F0407151A, 4F0407151 |
| 45 | 32870 | composants-de-direction | 4F0422831 |
| 45 | 15965 | composants-de-direction | 4F0422831 |
| 45 | 59067 | composants-de-direction | 4F0422831 |
| 45 | 106635 | composants-de-direction | 4F0422831 |
| 45 | 128181 | composants-de-direction | 4F0422831 |
| 82 | 23383 | composants-de-direction | 3812F4 |
| 45 | 31537 | composants-de-direction | 4F0422831 |
| 4913 | 32870 | barre-stabilisatrice-et-composants-associs | 2D0411041A, 9013230285 |
| 4913 | 119579 | barre-stabilisatrice-et-composants-associs | 2D0411041A, 9013230285 |
| 4913 | 15965 | barre-stabilisatrice-et-composants-associs | 2D0411041A, 9013230285 |
| 4717 | 117840 | barre-stabilisatrice-et-composants-associs | 508778 |
| 4717 | 31537 | barre-stabilisatrice-et-composants-associs | 508778 |
| 4911 | 7069 | barre-stabilisatrice-et-composants-associs | 2D0411052 |
| 4717 | 132326 | barre-stabilisatrice-et-composants-associs | 9809045780 |
| 4827 | 3741 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4845 | 3741 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 5025 | 733 | barre-stabilisatrice-et-composants-associs | 517857, 9670239580 |
| 60 | 23383 | joints-rotule-et-composants-associs | 9803434080, 3637430 |
| 425 | 59067 | cardan | 1K0407272EK, 1K0407272RR |
| 5017 | 32870 | culbuteur | SU001A3049 |
| 5017 | 119579 | culbuteur | SU001A3049 |

</details>

**Correctif B — systémique, à évaluer (hors livraison).** Pour un match `score=1` reposant
sur ≤2 réfs OE dont le n° d'article produit n'est PAS lié au véhicule (`searchType=0`),
masquer/dé-prioriser. Coût : 1 appel TecDoc par produit douteux au runtime (latence).
Risque : faux négatifs si le fournisseur n'a pas déclaré le linkage (décalage OE/kType
confirmé par Patrik). À valider avant toute mise en œuvre.

## Méthodologie

Pipeline reproduit fidèlement depuis `app/api/category/products/route.ts` (resolveNodeIds figé →
fallback dynamique par segment → getArticlesByVehicle perPage 1000 → buildOemSet → Step C engine
fallback → matchAndScoreOemSet → overrides). Throttle 300ms entre chaque appel TecDoc, séquencé.
Faux positifs confirmés UNIQUEMENT via le `genericArticleDescription` réel (fields:'full'), pas le
score de matching seul. Lecture seule DB prod. TecDoc provider 25902.
