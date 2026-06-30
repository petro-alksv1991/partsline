# Rapport QA exhaustif — BATCH 2 (segments additionnels, post-activation marques) — 2026-06-30

> **Contexte batch 2** : exécuté le 2026-06-30, APRÈS l'activation complète des marques TecAlliance
> (provider 25902) le matin même. Ce batch teste de NOUVEAUX kTypes (segments absents du batch 1 :
> italien, AWD/4Matic, utilitaires non-MB/Ford, asiatique) ET un catalogue de marques plus large.
> Tout gap catalogue apparaissant résolu par rapport à l'attendu = **effet de l'activation marques**
> (bonne nouvelle), pas une correction de bug. Méthodo identique au batch 1 (pipeline route.ts,
> ÉTAPE C/D/E, confirmation FP par preuve linkage searchType=0 — pas heuristique).

### kTypes batch 2 testés & segments

| kType | linkage | facettes | driveType | Libellé |
|---|---|---|---|---|
| 119852 | L | 655 | Traction avant | Fiat Doblo Cargo 263_ 1.3 D Multijet (IT, utilitaire non-MB/Ford) |
| 108006 | V | 694 | Traction intégrale | Mercedes Classe C T-Model S205 (re-test — vérif AWD/4Matic) |
| 33279 | L | 717 | Traction avant | RENAULT RENAULT MASTER III Fourgon (FV) (cache ×1) |
| 19977 | L | 717 | Traction avant | FIAT FIAT DUCATO Fourgon (250_) (cache ×1) |
| 19255 | V | 655 | Traction avant | TOYOTA TOYOTA YARIS (_P9_) (cache ×1) |
| 55337 | V | 680 | Traction avant | MERCEDES-BENZ MERCEDES-BENZ CLASSE A (W176) (cache ×1) |
| 138701 | V | 683 | Traction avant | VW VW GOLF VIII (CD1, DA1) (cache ×1) |
| 113674 | L | 716 | Traction avant | PEUGEOT PEUGEOT PARTNER Camionnette/Monospace (cache ×1) |
| 19050 | V | 719 | Traction avant | RENAULT RENAULT CLIO III (BR0/1, CR0/1) (cache ×1) |
| 11130 | L | 687 | Traction avant | PEUGEOT PEUGEOT EXPERT Fourgon (VF3A_, VF3U_, VF3X_) (cache ×1) |
| 28507 | L | 706 | Propulsion | MERCEDES-BENZ MERCEDES-BENZ VITO / MIXTO Fourgon (W639) (cache ×1) |
| 59730 | V | 703 | Traction avant | PEUGEOT PEUGEOT 308 II (LB_, LP_, LW_, LH_, L3_) (cache ×1) |
| 108851 | V | 662 | Traction avant | CITROËN CITROËN C4 GRAND PICASSO II (DA_, DE_) (cache ×1) |
| 152503 | L | 443 | Traction avant | FORD FORD TRANSIT CUSTOM V710 Fourgon (NRN) (cache ×1) |

_Transmission intégrale (driveType) détectée : **108006 (Traction intégrale = 4Matic)**. ⚠ Note importante : 108006 a **déjà été testé au batch 1** (c'était l'un des 4 cache-top) → contrairement à la prémisse du brief, l'**AWD/4Matic était donc déjà couvert au batch 1**, ce qui est confirmé ici. Aucun **nouveau** véhicule AWD présent dans le cache prod (tous les autres kTypes batch 2 = « Traction avant », sauf le Vito 28507 = « Propulsion » / RWD). Bilan segments : AWD couvert (re-confirmé), **RWD nouvellement couvert** via Vito W639 28507, italien (Doblo+Ducato), asiatique (Toyota Yaris), utilitaires non-MB/Ford (Master/Partner/Expert/Doblo/Ducato)._

### Non-régression batch 1 (overrides post-activation marques)

Les 29 overrides `incompatible` du batch 1 (QA 2026-06-30) re-vérifiés par linkage
`searchType=0` après activation des marques : **29/29 toujours corrects** (article toujours NON lié au véhicule).
Aucun override devenu faux → l'activation marques ne change rien (cause = réf OE partagée par
coïncidence, pas un accès marque). ✅

### Correctif appliqué & vérifié (Option A — post-validation)

Les **18 faux positifs avérés** (cf. § Faux positifs) ont été corrigés en prod via
`ProductKtypeOverride status='incompatible'` (`scripts/seed-qa-overrides-batch2.ts`, idempotent) —
total overrides incompatible **31 → 49**. Test ciblé de disparition
(`scripts/verify-batch2-overrides-applied.ts`, qui reproduit la shown-list de `route.ts` sur les
seuls 12 couples kType × catégorie concernés) : **18/18 produits confirmés masqués** (chacun matchait
l'oemSet → désormais exclu par l'override). Les catégories conservent leurs produits légitimes ; 2 couples
(19050 / barre-stabilisatrice, 113674 / kit-de-protection) affichent désormais 0 — **correct** : ces FP
étaient les seuls « matchs », donc l'affichage 0 devient un gap catalogue légitime, pas un bug.
`tsc --noEmit` 0 erreur · `test-nodeids-regression` vert. ✅

## Résumé exécutif

- **Combinaisons testées (kType × catégorie)** : 1274 — 316 avec résultats, 958 vides
- **kTypes testés** : 14 → 119852/L/655f, 108006/V/694f, 33279/L/717f, 19977/L/717f, 19255/V/655f, 55337/V/680f, 138701/V/683f, 113674/L/716f, 19050/V/719f, 11130/L/687f, 28507/L/706f, 59730/V/703f, 108851/V/662f, 152503/L/443f
- **Catégories en stock testées** : 91 (fort stock >10 : 26 ; faible stock 1-10 : 65)
- **Slot premium** : N/A (batch 2 — segments italien/AWD/utilitaire/asiatique)

> **Libellés véhicules** : les noms sont ceux du brief (indicatifs) ; le **numéro de kType fait foi**.
> La validation live a relevé des écarts avec TecDoc sur certains kTypes du brief (ex : 7069 → moteur
> BMW M51, 11200 → moteur « 19 DJ » / type L) — sans incidence sur les findings, basés sur le kType réel.

> **Confiance** : un finding est *fiable* quand la catégorie a un nodeId résolu (oemSet ciblé,
> complet). Quand le nodeId est vide, la route fait un *fetch global* (assemblyGroupNodeIds=undefined)
> souvent **tronqué à 1000 articles** → oemSet incomplet et non déterministe : ces findings sont
> *structurels* (limitation connue, cf. `lib/oem-match.ts`), pas des bugs de scoring.

| Verdict | Fiable (nodeId) | Structurel (fetch global tronqué) |
|---|---|---|
| 🔴 Faux positifs AVÉRÉS | **18** | 0 |
| 🔴 Faux négatifs | **0** | 0 |
| 🔴 Bugs 0-résultat (match ignoré) | **0** | 0 |

| Autres indicateurs | Compte |
|---|---|
| 🟡 Suspects FP non confirmés | 593 |
| 🟡 Override 'incompatible' avec match (à auditer) | 0 |
| 🟢 Gaps catalogue légitimes | 958 (86 slugs) |
| 🟢 Catégories 100% propres / testées | 85 / 91 |

## Faux positifs (PRIORITÉ CRITIQUE)

### Fiables (catégorie à nodeId résolu) — à corriger

| Slug | kType | Produit | SKU | NodeIds | Réfs matchées (provenance) | Preuve genericArticle |
|---|---|---|---|---|---|---|
| bras-de-suspension-et-composants-associs | 138701 (VW VW GOLF VIII (CD1, DA1) (cache ×1)) | 42 | 57-00237A-SX | 100208 | 8K0407505R:oem | nRefs=1 refs=[8K0407505R] source=[Kit de réparation, bras triangulaire] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 138701 (VW VW GOLF VIII (CD1, DA1) (cache ×1)) | 73 | 5702339SX | 100208 | 5N0407152:oem | nRefs=1 refs=[5N0407152] source=[Suspension, bras de liaison / Bras de liaison, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 138701 (VW VW GOLF VIII (CD1, DA1) (cache ×1)) | 76 | 5702342SX | 100208 | 5N0407151:oem | nRefs=1 refs=[5N0407151] source=[Suspension, bras de liaison / Bras de liaison, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 108851 (CITROËN CITROËN C4 GRAND PICASSO II (DA_, DE_) (cache ×1)) | 75 | 5700197SX | 100208 | 3520V2:oem | nRefs=1 refs=[3520V2] source=[Bras de liaison, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 19977 (FIAT FIAT DUCATO Fourgon (250_) (cache ×1)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 55337 (MERCEDES-BENZ MERCEDES-BENZ CLASSE A (W176) (cache ×1)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 138701 (VW VW GOLF VIII (CD1, DA1) (cache ×1)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction / Joint-soufflet, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 119852 (Fiat Doblo Cargo 263_ 1.3 D Multijet (IT, utilitaire non-MB/Ford)) | 4827 | 818048110 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 119852 (Fiat Doblo Cargo 263_ 1.3 D Multijet (IT, utilitaire non-MB/Ford)) | 4845 | 38822 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=7 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 19050 (RENAULT RENAULT CLIO III (BR0/1, CR0/1) (cache ×1)) | 4717 | 19397 | 100573,100210 | 508778:oem | nRefs=1 refs=[508778] source=[Entretoise/tige, stabilisateur] | article TecDoc=8 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 19050 (RENAULT RENAULT CLIO III (BR0/1, CR0/1) (cache ×1)) | 4827 | 818048110 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 19050 (RENAULT RENAULT CLIO III (BR0/1, CR0/1) (cache ×1)) | 4845 | 38822 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=7 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 11130 (PEUGEOT PEUGEOT EXPERT Fourgon (VF3A_, VF3U_, VF3X_) (cache ×1)) | 4942 | 3505701 | 100573,100210 | 4419291:oem | nRefs=1 refs=[4419291] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 11130 (PEUGEOT PEUGEOT EXPERT Fourgon (VF3A_, VF3U_, VF3X_) (cache ×1)) | 4846 | 2304030 | 100573,100210 | 4419291:oem | nRefs=1 refs=[4419291] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| joints-rotule-et-composants-associs | 119852 (Fiat Doblo Cargo 263_ 1.3 D Multijet (IT, utilitaire non-MB/Ford)) | 60 | 5210085SX | 100581 | 352538:oem | nRefs=1 refs=[352538] source=[Rotule de suspension] | article TecDoc=1 mais lié kType=0 → NON compatible |
| culbuteur | 108006 (Mercedes Classe C T-Model S205 (re-test — vérif AWD/4Matic)) | 5017 | 422010710 | 100424 | SU001A3049:oem | nRefs=1 refs=[SU001A3049] source=[Poussoir de soupape] | article TecDoc=1 mais lié kType=0 → NON compatible |
| culbuteur | 55337 (MERCEDES-BENZ MERCEDES-BENZ CLASSE A (W176) (cache ×1)) | 5017 | 422010710 | 100424 | SU001A3049:oem | nRefs=1 refs=[SU001A3049] source=[Poussoir de soupape] | article TecDoc=1 mais lié kType=0 → NON compatible |
| kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension | 113674 (PEUGEOT PEUGEOT PARTNER Camionnette/Monospace (cache ×1)) | 4957 | 900081 | 100371 | 503370:oem 525431:oem | nRefs=2 refs=[503370,525431] source=[Kit de réparation, coupelle de suspension] | article TecDoc=7 mais lié kType=0 → NON compatible |

## Faux négatifs (PRIORITÉ CRITIQUE)

### Fiables (catégorie à nodeId résolu) — à corriger

_Aucun faux négatif : tout produit en stock dont une réf ∈ oemSet est bien affiché (hors override 'incompatible' explicite)._

## Bugs 0-résultat (match ignoré — CRITIQUE)

_Aucun : chaque « 0 résultat » correspond à un gap catalogue légitime (aucune réf stock dans l'oemSet TecDoc)._

## Suspects faux-positif NON confirmés (transparence, pas d'action)

Produits affichés via une réf OE partagée (pas leur n° d'article fournisseur) mais RÉFUTÉS
comme faux positif par au moins un critère : ≥3 réfs OE partagées (compatibilité réelle), OU
même type de pièce que l'article-source TecDoc, OU n° d'article lié au véhicule (searchType=0).
Match jugé réel (cf. cas INA 530069931). Les cas « non tranchés » (réf produit absente de
TecDoc) figurent aussi ici — à vérifier manuellement si besoin.

| Slug | kType | Produit | SKU | Réfs (provenance) |
|---|---|---|---|---|
| filtres-air | 55337 | 468 | C2735 | 281132B000:oem |
| filtres-air | 55337 | 2216 | SKU-1781035188908-1295 | 178010D090:oem |
| filtres-air | 138701 | 1704 | SKU-1781035188908-783 | 5QM129620B:oem |
| filtres-air | 113674 | 1664 | SKU-1781035188908-743 | 1444FG:oem |
| filtres-air | 19050 | 201 | 109136 | 1444FE:oem 1444VK:oem 1444PR:oem 1444PT:oem 1444FF:oem |
| filtres-air | 19050 | 3675 | SKU-1781035188908-2754 | 1654600Q0D:oem |
| filtres-air | 19050 | 3086 | SKU-1781035188908-2165 | 1444FF:oem 1444VK:oem 1444FE:oem 1444PR:oem 1444PT:oem 9650608480:oem |
| filtres-air | 108851 | 135 | 100384 | 9800097580:oem 3639397:oem SU001A3728:oem |
| filtres-air | 108851 | 538 | B2C063PR | 9800097580:oem |
| filtre-d-habitacle | 108006 | 361 | 36179 | 1668300118:oem A1668300118:oem |
| filtre-d-habitacle | 108006 | 514 | CUK260282 | A1668300018:oem 1668308200:oem 1668307201:oem A1668300318:oem 1668300318:oem A1668308200:oem A1668300118:oem 2928300000:oem 1668300018:oem A2928300000:oem 1668300118:oem A1668307201:oem |
| filtre-d-habitacle | 108006 | 661 | PURPC3034AG2 | A1668300118:oem 1668300118:oem |
| filtre-d-habitacle | 33279 | 376 | 32366 | 13271191:oem 13503677:oem 95527473:oem 1808061:oem 1808246:oem |
| filtre-d-habitacle | 33279 | 629 | LAK467S | 64119163329:oem 64119272642:oem |
| filtre-d-habitacle | 33279 | 3532 | SKU-1781035188908-2611 | 52420930:oem J13271191:oem 52102242:oem 13271191:oem 13271190:oem 13503677:oem 1808061:oem 1808246:oem 1808524:oem 95527473:oem 95369731:oem 13503675:oem |
| filtre-d-habitacle | 33279 | 1454 | SKU-1781035188908-533 | 13271191:oem 1808246:oem |
| filtre-d-habitacle | 19255 | 219 | LAK307 | GS3L61148:oem |
| filtre-d-habitacle | 19255 | 400 | 22284 | 4F0819439B:oem |
| filtre-d-habitacle | 19255 | 404 | ADM52503 | GJ6A61P119B:oem GJ6A61P119A:oem GP6B61P11:oem GJ6A61P119C:oem GJ6A61P11A9A:oem GJ6B61P11:oem GJ6A61P11:oem GJ6A61P11A9B:oem GJ6A61P11A:oem EG2161P11:oem |
| filtre-d-habitacle | 19255 | 2889 | SKU-1781035188908-1968 | 9586061M00000:oem |
| filtre-d-habitacle | 19255 | 3030 | SKU-1781035188908-2109 | 4F0819439B:oem |
| filtre-d-habitacle | 113674 | 2571 | SKU-1781035188908-1650 | 6479A2:oem 6447SZ:oem 6447SQ:oem |
| filtre-d-habitacle | 113674 | 2390 | SKU-1781035188908-1469 | 6447HP:oem 6447KR:oem 6479A1:oem |
| filtre-d-habitacle | 113674 | 2180 | SKU-1781035188908-1259 | MF1455700380:oem C2Z6525:oem |
| filtre-d-habitacle | 113674 | 3017 | SKU-1781035188908-2096 | C2Z6525:oem MF1455700380:oem |
| filtre-d-habitacle | 19050 | 2762 | SKU-1781035188908-1841 | 1609428180:oem |
| filtre-d-habitacle | 19050 | 332 | 36024 | 1609428180:oem |
| filtre-d-habitacle | 19050 | 3174 | SKU-1781035188908-2253 | 7711228912:oem |
| filtre-d-habitacle | 11130 | 323 | 24540 | 647943:oem 6447TC:oem 6441EJ:oem 6447RG:oem |
| filtre-d-habitacle | 108851 | 219 | LAK307 | 2E0819021F:oem 9068300218:oem A9068300218:oem 2E0819638:oem |
| filtre-d-habitacle | 108851 | 1213 | SKU-1781035188908-292 | 2E0819021F:oem 2E0819638:oem |
| filtre-d-habitacle | 108851 | 4761 | SAK260252 | 9833351080:oem |
| filtre-d-habitacle | 108851 | 623 | E6902LC2 | 9833351080:oem |
| filtre-d-habitacle | 108851 | 2390 | SKU-1781035188908-1469 | 6447HP:oem 6447KR:oem 6479A1:oem |
| filtre-d-habitacle | 108851 | 2180 | SKU-1781035188908-1259 | MF1455700380:oem C2Z6525:oem |
| filtre-d-habitacle | 108851 | 3017 | SKU-1781035188908-2096 | C2Z6525:oem MF1455700380:oem |
| filtre-d-habitacle | 108851 | 1819 | SKU-1781035188908-898 | 2E0819638:oem |
| filtre-d-habitacle | 108851 | 232 | 30640 | A9068300218:oem 9068300218:oem |
| filtre-d-habitacle | 152503 | 360 | 48498 | 5128504:oem 31369456:oem 31404959:oem |
| filtre-d-habitacle | 152503 | 524 | 37049 | 1709013:oem 1776360:oem 2504776:oem AV6N19G244AA:oem 31404958:oem 31369455:oem |
| plaquettes-de-frein | 108006 | 495 | 2115201 | LP3642:oem A0004208103:oem 0004206502:oem 000420790228:oem A0004207402:oem A000420790228:oem 0004208103:oem A0004206502:oem 0004207402:oem |
| plaquettes-de-frein | 108006 | 4667 | GDB1622 | 8E0698451D:oem 8E0698451E:oem 8E0698451F:oem 8E0698451L:oem |
| plaquettes-de-frein | 108006 | 740 | 2355402 | 8E0698451:oem 8E0698451A:oem 4254C5:oem JZW698451A:oem 6R0698451:oem 4B0698451E:oem 1K0698451M:oem 1J0698451F:oem 1J0698451P:oem 1345340:oem JZW698451:oem 440606418R:oem 8E0698451K:oem 1J0698451G:oem 1E0698451G:oem 1E0698451:oem 1H0698451:oem 1K0698451J:oem YM212M008CA:oem 1J0698451B:oem 1J0698451D:oem 4B0698451:oem 425233:oem 4D0698451C:oem 1J0698451:oem 1J0698451H:oem 7M0698451:oem 1607083280:oem JZW698451C:oem 1J0698451R:oem 5K0698451B:oem 1115107:oem 3B0698451:oem 1K0698451C:oem 1J0698451J:oem 425223:oem 1J0698451L:oem 1611456380:oem 3B0698451A:oem 4B0698451B:oem 1608520380:oem 1343514:oem 1J0698451M:oem 5Q0698451A:oem 1H0698451D:oem 7M3698451A:oem 1J0698451S:oem 1J0698451E:oem 425467:oem 4D0698451D:oem 8D0698451:oem 1J0698451N:oem 425241:oem 1027640:oem 425428:oem 4D0698451E:oem 425232:oem 4B0698451A:oem 1J0698451C:oem 1K0698451A:oem 1608681580:oem 1H0698451A:oem 9404252328:oem 425420:oem 9467529088:oem 1668247480:oem 95WX2M008BA:oem 1J0698451K:oem 425396:oem 9467648988:oem |
| plaquettes-de-frein | 108006 | 743 | 2391401 | 8E0698451F:oem |
| plaquettes-de-frein | 108006 | 4659 | GDB1736 | 0054200820:oem 0054201520:oem 0064207120:oem 0074201620:oem 0074205520:oem 0074209220:oem A0054201520:oem A0074205520:oem |
| plaquettes-de-frein | 108006 | 880 | GDB1330 | 4B0698451A:oem 1J0698451:oem 1K0698451J:oem 6X0698451A:oem 1J0698451L:oem 1K0698451C:oem 1J0698451K:oem 8E0698451K:oem 4D0698451E:oem 3B0698451A:oem 1J0698451G:oem 5K0698451B:oem 1J0698451J:oem 4B0698451:oem 1J0698451B:oem 1J0698451P:oem 1J0698451E:oem 5Q0698451A:oem 8E0698451D:oem 1J0698451N:oem 3B0698451:oem 4D0698451D:oem 8E0698451E:oem 1J0698451F:oem 1H0698451D:oem 4B0698451B:oem 1J0698451R:oem 1J0698451H:oem 1J0698451D:oem 4B0698451E:oem 1J0698451M:oem 8E0698451A:oem 8E0698451:oem JZW698451B:oem 425223:oem 425428:oem 1608681580:oem 1608520380:oem 425396:oem 425467:oem 425241:oem 1115107:oem 1027640:oem YM212M008CA:oem 440603530R:oem 440605839R:oem 440602466R:oem 440600364R:oem 7701208213:oem 7701208421:oem 7701207695:oem 440607960R:oem 440600295R:oem 7701206343:oem 6025371650:oem 440605713R:oem 410606678R:oem 440603511R:oem 7701208416:oem 7701209841:oem 7701207484:oem 7701206784:oem 7701209735:oem 6X0698451:oem JZW698451C:oem 1J0698451S:oem JZW698451A:oem JZW698451:oem 6R0698451:oem 1K0698451M:oem |
| plaquettes-de-frein | 108006 | 4673 | GDB1328 | 1668247480:oem 1E0698451G:oem 1345340:oem 1E0698451A:oem 1E0698451:oem |
| plaquettes-de-frein | 108006 | 4865 | 13047028202 | 1J0698451:oem 1J0698451F:oem 1J0698451J:oem 1J0698451P:oem 425241:oem 425467:oem 1611456380:oem 425223:oem E172197:oem 1K0698451A:oem 1K0698451C:oem 1K0698451J:oem 5K0698451B:oem 3B0698451A:oem 8E0698451A:oem 8E0698451K:oem 1J0698451H:oem 1J0698451L:oem 1K0698451M:oem 3B0698451:oem 4B0698451:oem 4B0698451A:oem 4B0698451B:oem 4B0698451E:oem 4D0698451C:oem 8E0698451:oem 8E0698451L:oem |
| plaquettes-de-frein | 33279 | 4667 | GDB1622 | 8E0698451D:oem 8E0698451E:oem 8E0698451L:oem |
| plaquettes-de-frein | 33279 | 740 | 2355402 | 8E0698451:oem 8E0698451A:oem JZW698451A:oem 1613193480:oem JZW698451:oem 4254C1:oem 1617250180:oem 1607083280:oem JZW698451C:oem 1611456380:oem 1608520380:oem 425428:oem E172204:oem 1608681580:oem 1668247480:oem 425396:oem 1616872680:oem 1623180580:oem |
| plaquettes-de-frein | 33279 | 880 | GDB1330 | 8E0698451D:oem 8E0698451E:oem 8E0698451A:oem 8E0698451:oem 425428:oem 1608681580:oem 1608520380:oem 1623180580:oem 4254C1:oem 425396:oem 1647894080:oem 1668247680:oem E172204:oem 1617190980:oem 3649110:oem 440605839R:oem 440602466R:oem 440607960R:oem 440600295R:oem 440605713R:oem 8671016582:oem 7701209841:oem 7701207484:oem 7701209735:oem JZW698451C:oem JZW698451A:oem JZW698451:oem 0986466683:oem |
| plaquettes-de-frein | 33279 | 4673 | GDB1328 | 1668247480:oem 0986466683:oem |
| plaquettes-de-frein | 33279 | 4865 | 13047028202 | 1611456380:oem E172204:oem 8E0698451A:oem 8E0698451:oem 8E0698451L:oem |
| plaquettes-de-frein | 19977 | 4661 | GDB1740 | 425368:oem |
| plaquettes-de-frein | 55337 | 4684 | LP1046 | 0084204620:oem |
| plaquettes-de-frein | 138701 | 4620 | GDB1658 | 1K0698151J:oem 1K0698151F:oem |
| plaquettes-de-frein | 138701 | 292 | 13046026682 | 1647880280:oem |
| plaquettes-de-frein | 138701 | 4667 | GDB1622 | WHT010085:oem |
| plaquettes-de-frein | 138701 | 4669 | GDB1386 | 1J0698151D:oem 1J0698151E:oem 1J0698151F:oem 1J0698151G:oem 1K0698151A:oem 1K0698151K:oem 1J0698151P:oem 1K0698151D:oem |
| plaquettes-de-frein | 138701 | 740 | 2355402 | 1J0698451F:oem 1E0698451D:oem 1E0698451G:oem 1H0698451:oem 1J0698451B:oem 1J0698451D:oem 1J0698451:oem 1E0698451E:oem 1H0615415A:oem 1H0615415:oem 1E0698451B:oem 1J0698451E:oem 1E0698451C:oem 1J0698451C:oem 1H0615415D:oem 1H0698451A:oem 9467648988:oem |
| … | | | | (+533 lignes) |

## Gaps catalogue légitimes (0 résultat correct — pas d'action)

958 couples (kType × catégorie) où l'affichage de 0 produit est CORRECT : aucune
réf du stock de la catégorie n'apparaît dans l'oemSet TecDoc du véhicule. Slugs concernés (86) :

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
- cardan
- kit-de-rparation-trier-de-frein
- joint-d-tanchit-vilebrequin
- capteur-abs
- botier-de-filtre-huile
- carter-de-distribution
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

**Caractère systémique.** 13 produits distincts sont concernés ; plusieurs
apparaissent sur **plusieurs véhicules** de l'échantillon → ils polluraient aussi d'autres
véhicules hors échantillon partageant la même réf OE. Détail par produit :

| Produit | SKU | Titre | #kTypes touchés | kTypes |
|---|---|---|---|---|
| 45 | 1417203SX | 14-17203-SX STELLOX steering rack boot !  | 3 | 19977, 55337, 138701 |
| 4827 | 818048110 | Biellette de barre stabilisatrice FAG 818 0481 1 | 2 | 119852, 19050 |
| 4845 | 38822 | Biellette de barre stabilisatrice FEBI BILSTEIN  | 2 | 119852, 19050 |
| 5017 | 422010710 | Culbuteur, distribution INA 422 0107 10 | 2 | 108006, 55337 |
| 42 | 57-00237A-SX | 57-00237A-SX STELLOX front upper control arm | 1 | 138701 |
| 73 | 5702339SX | 57-02339-SX STELLOX front control arm !  | 1 | 138701 |
| 76 | 5702342SX | 57-02342-SX STELLOX front control arm !  | 1 | 138701 |
| 75 | 5700197SX | 57-00197-SX STELLOX front lower control arm !  | 1 | 108851 |
| 4717 | 19397 | Biellette de barre stabilisatrice FEBI BILSTEIN  | 1 | 19050 |
| 4942 | 3505701 | Biellette de barre stabilisatrice LEMFÖRDER 3505 | 1 | 11130 |
| 4846 | 2304030 | Biellette de barre stabilisatrice SASIC 2304030 | 1 | 11130 |
| 60 | 5210085SX | 52-10085-SX STELLOX ball joint !  | 1 | 119852 |
| 4957 | 900081 | Soufflet de protection amortisseur SACHS 900 081 | 1 | 113674 |

**Correctif A — ciblé, immédiat, sûr (recommandé pour la livraison).**
`ProductKtypeOverride { status: 'incompatible' }` pour chaque couple (produit, kType) ci-dessous.
Précis, zéro risque de faux négatif. Limite : ne couvre que les couples testés (re-balayer
périodiquement, ou compléter via le mécanisme B). **NON appliqué — décision en attente.**

<details><summary>18 overrides incompatible proposés (productId × kType)</summary>

| productId | kTypeNumber | slug | réf(s) à l'origine du faux match |
|---|---|---|---|
| 42 | 138701 | bras-de-suspension-et-composants-associs | 8K0407505R |
| 73 | 138701 | bras-de-suspension-et-composants-associs | 5N0407152 |
| 76 | 138701 | bras-de-suspension-et-composants-associs | 5N0407151 |
| 75 | 108851 | bras-de-suspension-et-composants-associs | 3520V2 |
| 45 | 19977 | composants-de-direction | 4F0422831 |
| 45 | 55337 | composants-de-direction | 4F0422831 |
| 45 | 138701 | composants-de-direction | 4F0422831 |
| 4827 | 119852 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4845 | 119852 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4717 | 19050 | barre-stabilisatrice-et-composants-associs | 508778 |
| 4827 | 19050 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4845 | 19050 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4942 | 11130 | barre-stabilisatrice-et-composants-associs | 4419291 |
| 4846 | 11130 | barre-stabilisatrice-et-composants-associs | 4419291 |
| 60 | 119852 | joints-rotule-et-composants-associs | 352538 |
| 5017 | 108006 | culbuteur | SU001A3049 |
| 5017 | 55337 | culbuteur | SU001A3049 |
| 4957 | 113674 | kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension | 503370, 525431 |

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
