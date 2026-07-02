# Rapport QA exhaustif — BATCH 3 (panel élargi, véhicules jamais audités) — 2026-07-02

> **Contexte batch 3** : audit du panel ÉLARGI (2026-07-02). Panel auto-sélectionné depuis
> VehicleLookupCache prod (top trafic), EXCLUANT les 33 kTypes déjà testés en batch 1+2 —
> véhicules JAMAIS audités : marques neuves (Volvo, Opel, Iveco, Lexus), SUV premium
> (BMW X3, Audi Q5, RAV4, Tiguan), utilitaires (Trafic, Vivaro, Sprinter B907/B904, Berlingo),
> monospaces (Touran, Zafira, Scénic). Pipeline route.ts complet (blocklist sous-composants +
> gate linkage universel), confirmation FP par preuve linkage searchType=0 — jamais heuristique.

### kTypes batch 3 testés & segments

| kType | linkage | facettes | driveType | Libellé |
|---|---|---|---|---|
| 10878 | V | 615 | Traction avant | CITROËN DS5 (cache ×2) |
| 106279 | V | 585 | Traction avant | VOLVO V40 (525) (cache ×2) |
| 106266 | L | 651 | Traction avant | OPEL VIVARO B Fourgon (X82) (cache ×2) |
| 145525 | L | 582 | Traction avant | RENAULT TRAFIC III Fourgon (FG_) (cache ×1) |
| 31567 | V | 601 | Traction avant | TOYOTA VERSO (_R2_) (cache ×1) |
| 31136 | V | 617 | Traction intégrale | TOYOTA RAV 4 III (_A3_) (cache ×1) |
| 31011 | V | 732 | Traction intégrale | BMW X3 (E83) (cache ×1) |
| 19634 | V | 802 | Traction avant | VW TOURAN (1T1, 1T2) (cache ×1) |
| 16658 | V | 700 | Propulsion | MERCEDES-BENZ CLK (C209) (cache ×1) |
| 13163 | V | 692 | Traction intégrale | MERCEDES-BENZ CLASSE M (W163) (cache ×1) |
| 133255 | L | 640 | Traction avant | CITROËN BERLINGO Camionnette/Monospace (K9) (cache ×1) |
| 10929 | V | 775 | Traction avant | VW TIGUAN (5N_) (cache ×1) |
| 5853 | V | 737 | Traction avant | RENAULT SCÉNIC III (JZ0/1_) (cache ×1) |
| 45231 | V | 460 | Traction avant | LEXUS RX (_U3_) (cache ×1) |
| 129833 | V | 573 | Traction avant | TOYOTA RAV 4 IV (_A4_) (cache ×1) |
| 131250 | L | 678 | Propulsion | MERCEDES-BENZ SPRINTER 3,5-t Fourgon (B907, B910) (cache ×1) |
| 19053 | V | 763 | Traction avant | RENAULT CLIO III (BR0/1, CR0/1) variante (cache ×1) |
| 18691 | V | 704 | Traction avant | OPEL ZAFIRA / ZAFIRA FAMILY B (A05) (cache ×1) |
| 14983 | L | 691 | Propulsion | MERCEDES-BENZ SPRINTER 4-t Châssis (B904) (cache ×1) |
| 57393 | V | 667 | Traction avant | RENAULT SCÉNIC III (JZ0/1_) variante (cache ×1) |

_Transmission intégrale (driveType) détectée : 31136 (Traction intégrale), 31011 (Traction intégrale), 13163 (Traction intégrale)._

### Non-régression batch 1 (overrides post-activation marques)

Les 47 overrides `incompatible` du batch 1 (QA 2026-06-30) re-vérifiés par linkage
`searchType=0` après activation des marques : **47/47 toujours corrects** (article toujours NON lié au véhicule).
Aucun override devenu faux → l'activation marques ne change rien (cause = réf OE partagée par
coïncidence, pas un accès marque). ✅

## Résumé exécutif

- **Combinaisons testées (kType × catégorie)** : 1960 — 395 avec résultats, 1565 vides
- **kTypes testés** : 20 → 10878/V/615f, 106279/V/585f, 106266/L/651f, 145525/L/582f, 31567/V/601f, 31136/V/617f, 31011/V/732f, 19634/V/802f, 16658/V/700f, 13163/V/692f, 133255/L/640f, 10929/V/775f, 5853/V/737f, 45231/V/460f, 129833/V/573f, 131250/L/678f, 19053/V/763f, 18691/V/704f, 14983/L/691f, 57393/V/667f
- **Catégories en stock testées** : 98 (fort stock >10 : 27 ; faible stock 1-10 : 71)
- **Slot premium** : N/A (batch 3 — панель élargi, véhicules jamais audités : Volvo/Opel/Iveco/Lexus/BMW X3/Audi Q5/SUV/LCV/MPV)

> **Libellés véhicules** : les noms sont ceux du brief (indicatifs) ; le **numéro de kType fait foi**.
> La validation live a relevé des écarts avec TecDoc sur certains kTypes du brief (ex : 7069 → moteur
> BMW M51, 11200 → moteur « 19 DJ » / type L) — sans incidence sur les findings, basés sur le kType réel.

> **Confiance** : un finding est *fiable* quand la catégorie a un nodeId résolu (oemSet ciblé,
> complet). Quand le nodeId est vide, la route fait un *fetch global* (assemblyGroupNodeIds=undefined)
> souvent **tronqué à 1000 articles** → oemSet incomplet et non déterministe : ces findings sont
> *structurels* (limitation connue, cf. `lib/oem-match.ts`), pas des bugs de scoring.

| Verdict | Fiable (nodeId) | Structurel (fetch global tronqué) |
|---|---|---|
| 🔴 Faux positifs AVÉRÉS | **48** | 2 |
| 🔴 Faux négatifs | **0** | 0 |
| 🔴 Bugs 0-résultat (match ignoré) | **0** | 0 |

| Autres indicateurs | Compte |
|---|---|
| 🟡 Suspects FP non confirmés | 831 |
| 🟡 Override 'incompatible' avec match (à auditer) | 0 |
| 🟢 Gaps catalogue légitimes | 1565 (96 slugs) |
| 🟢 Catégories 100% propres / testées | 88 / 98 |

## Faux positifs (PRIORITÉ CRITIQUE)

### Fiables (catégorie à nodeId résolu) — à corriger

| Slug | kType | Produit | SKU | NodeIds | Réfs matchées (provenance) | Preuve genericArticle |
|---|---|---|---|---|---|---|
| bras-de-suspension-et-composants-associs | 10878 (CITROËN DS5 (cache ×2)) | 78 | 5700196SX | 100208 | 3520V2:oem 1610938080:oem | nRefs=2 refs=[3520V2,1610938080] source=[Suspension, bras de liaison] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 19634 (VW TOURAN (1T1, 1T2) (cache ×1)) | 73 | 5702339SX | 100208 | 5N0407152:oem | nRefs=1 refs=[5N0407152] source=[Suspension, bras de liaison / Bras de liaison, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 19634 (VW TOURAN (1T1, 1T2) (cache ×1)) | 76 | 5702342SX | 100208 | 5N0407151:oem | nRefs=1 refs=[5N0407151] source=[Suspension, bras de liaison / Bras de liaison, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 133255 (CITROËN BERLINGO Camionnette/Monospace (K9) (cache ×1)) | 75 | 5700197SX | 100208 | 3520V2:oem | nRefs=1 refs=[3520V2] source=[Bras de liaison, suspension de roue] | article TecDoc=1 mais lié kType=0 → NON compatible |
| bras-de-suspension-et-composants-associs | 14983 (MERCEDES-BENZ SPRINTER 4-t Châssis (B904) (cache ×1)) | 42 | 57-00237A-SX | 100208 | 8K0407505N:oem | nRefs=1 refs=[8K0407505N] source=[Suspension, bras de liaison] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 10878 (CITROËN DS5 (cache ×2)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 106279 (VOLVO V40 (525) (cache ×2)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 106266 (OPEL VIVARO B Fourgon (X82) (cache ×2)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 31011 (BMW X3 (E83) (cache ×1)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 19634 (VW TOURAN (1T1, 1T2) (cache ×1)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction / Joint-soufflet, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 16658 (MERCEDES-BENZ CLK (C209) (cache ×1)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 133255 (CITROËN BERLINGO Camionnette/Monospace (K9) (cache ×1)) | 65 | 5100804SX | 100199,100012,100594,100591 | 381789:oem 381776:oem | nRefs=2 refs=[381789,381776] source=[Rotule de barre de connexion] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 133255 (CITROËN BERLINGO Camionnette/Monospace (K9) (cache ×1)) | 66 | 5100805SX | 100199,100012,100594,100591 | 381788:oem 381775:oem | nRefs=2 refs=[381788,381775] source=[Rotule de barre de connexion] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 10929 (VW TIGUAN (5N_) (cache ×1)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction / Joint-soufflet, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 5853 (RENAULT SCÉNIC III (JZ0/1_) (cache ×1)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction / Joint-soufflet, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-direction | 57393 (RENAULT SCÉNIC III (JZ0/1_) variante (cache ×1)) | 45 | 1417203SX | 100199,100012,100594,100591 | 4F0422831:oem | nRefs=1 refs=[4F0422831] source=[Jeu de joints-soufflets, direction / Joint-soufflet, direction] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 10878 (CITROËN DS5 (cache ×2)) | 5025 | 4324901 | 100573,100210 | 517857:oem 9670239580:oem | nRefs=2 refs=[517857,9670239580] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 106279 (VOLVO V40 (525) (cache ×2)) | 4877 | 3201001 | 100573,100210 | 1469208:oem 1734686:oem | nRefs=2 refs=[1469208,1734686] source=[Entretoise/tige, stabilisateur] | article TecDoc=2 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 106279 (VOLVO V40 (525) (cache ×2)) | 4827 | 818048110 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 106279 (VOLVO V40 (525) (cache ×2)) | 4845 | 38822 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=7 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 106266 (OPEL VIVARO B Fourgon (X82) (cache ×2)) | 4717 | 19397 | 100573,100210 | 508778:oem | nRefs=1 refs=[508778] source=[Entretoise/tige, stabilisateur] | article TecDoc=8 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 106266 (OPEL VIVARO B Fourgon (X82) (cache ×2)) | 4827 | 818048110 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 106266 (OPEL VIVARO B Fourgon (X82) (cache ×2)) | 4845 | 38822 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=7 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 145525 (RENAULT TRAFIC III Fourgon (FG_) (cache ×1)) | 4717 | 19397 | 100573,100210 | 508778:oem | nRefs=1 refs=[508778] source=[Entretoise/tige, stabilisateur] | article TecDoc=8 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 145525 (RENAULT TRAFIC III Fourgon (FG_) (cache ×1)) | 4827 | 818048110 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 145525 (RENAULT TRAFIC III Fourgon (FG_) (cache ×1)) | 4845 | 38822 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=7 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 31011 (BMW X3 (E83) (cache ×1)) | 4827 | 818048110 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 31011 (BMW X3 (E83) (cache ×1)) | 4845 | 38822 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=7 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 16658 (MERCEDES-BENZ CLK (C209) (cache ×1)) | 4717 | 19397 | 100573,100210 | 508778:oem | nRefs=1 refs=[508778] source=[Entretoise/tige, stabilisateur] | article TecDoc=8 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 16658 (MERCEDES-BENZ CLK (C209) (cache ×1)) | 4827 | 818048110 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 16658 (MERCEDES-BENZ CLK (C209) (cache ×1)) | 4845 | 38822 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=7 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 5853 (RENAULT SCÉNIC III (JZ0/1_) (cache ×1)) | 4717 | 19397 | 100573,100210 | 508778:oem | nRefs=1 refs=[508778] source=[Entretoise/tige, stabilisateur] | article TecDoc=8 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 19053 (RENAULT CLIO III (BR0/1, CR0/1) variante (cache ×1)) | 4717 | 19397 | 100573,100210 | 508778:oem | nRefs=1 refs=[508778] source=[Entretoise/tige, stabilisateur] | article TecDoc=8 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 19053 (RENAULT CLIO III (BR0/1, CR0/1) variante (cache ×1)) | 4827 | 818048110 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 19053 (RENAULT CLIO III (BR0/1, CR0/1) variante (cache ×1)) | 4845 | 38822 | 100573,100210 | 546180002R:oem | nRefs=1 refs=[546180002R] source=[Entretoise/tige, stabilisateur] | article TecDoc=7 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 14983 (MERCEDES-BENZ SPRINTER 4-t Châssis (B904) (cache ×1)) | 140 | 1006150011 | 100573,100210 | 2E0411041E:oem | nRefs=1 refs=[2E0411041E] source=[Suspension, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 14983 (MERCEDES-BENZ SPRINTER 4-t Châssis (B904) (cache ×1)) | 4977 | 38536 | 100573,100210 | 2E0511413G:oem | nRefs=1 refs=[2E0511413G] source=[Suspension, stabilisateur] | article TecDoc=5 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 14983 (MERCEDES-BENZ SPRINTER 4-t Châssis (B904) (cache ×1)) | 4815 | TC1923 | 100573,100210 | 9063201789:oem 2E0411317C:oem | nRefs=2 refs=[9063201789,2E0411317C] source=[Entretoise/tige, stabilisateur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| barre-stabilisatrice-et-composants-associs | 57393 (RENAULT SCÉNIC III (JZ0/1_) variante (cache ×1)) | 4717 | 19397 | 100573,100210 | 508778:oem | nRefs=1 refs=[508778] source=[Entretoise/tige, stabilisateur] | article TecDoc=8 mais lié kType=0 → NON compatible |
| injecteur | 31011 (BMW X3 (E83) (cache ×1)) | 4903 | 883690 | 102800,102799 | 059130519:oem | nRefs=1 refs=[059130519] source=[Kit de joints, injecteur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| lubrifiants-moteurs | 45231 (LEXUS RX (_U3_) (cache ×1)) | 185 | 106376 | 100754,100003,100506,100002,104156,100134,706215,100535,100538 | 83212365933:oem | nRefs=1 refs=[83212365933] source=[Huile moteur] | article TecDoc=6 mais lié kType=0 → NON compatible |
| lubrifiants-moteurs | 45231 (LEXUS RX (_U3_) (cache ×1)) | 186 | 106377 | 100754,100003,100506,100002,104156,100134,706215,100535,100538 | 83212365933:oem | nRefs=1 refs=[83212365933] source=[Huile moteur] | article TecDoc=6 mais lié kType=0 → NON compatible |
| joints-rotule-et-composants-associs | 18691 (OPEL ZAFIRA / ZAFIRA FAMILY B (A05) (cache ×1)) | 60 | 5210085SX | 100581 | 352830:oem | nRefs=1 refs=[352830] source=[Rotule de suspension] | article TecDoc=1 mais lié kType=0 → NON compatible |
| culbuteur | 131250 (MERCEDES-BENZ SPRINTER 3,5-t Fourgon (B907, B910) (cache ×1)) | 5017 | 422010710 | 100424 | SU001A3049:oem | nRefs=1 refs=[SU001A3049] source=[Poussoir de soupape] | article TecDoc=1 mais lié kType=0 → NON compatible |
| kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension | 10878 (CITROËN DS5 (cache ×2)) | 4957 | 900081 | 100371 | 503370:oem 525431:oem | nRefs=2 refs=[503370,525431] source=[Kit de réparation, coupelle de suspension] | article TecDoc=7 mais lié kType=0 → NON compatible |
| kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension | 131250 (MERCEDES-BENZ SPRINTER 3,5-t Fourgon (B907, B910) (cache ×1)) | 4708 | 940003 | 100371 | 9063230292:oem A9063230292:oem | nRefs=2 refs=[9063230292,A9063230292] source=[Kit de réparation, coupelle de suspension] | article TecDoc=6 mais lié kType=0 → NON compatible |
| dmarreur | 5853 (RENAULT SCÉNIC III (JZ0/1_) (cache ×1)) | 58 | 0610209SX | 100359,100353 | 9688268480:oem | nRefs=1 refs=[9688268480] source=[Induit, démarreur] | article TecDoc=1 mais lié kType=0 → NON compatible |
| composants-de-l-admission | 31011 (BMW X3 (E83) (cache ×1)) | 727 | 714132200 | 100386,100494 | 11617812938:oem | nRefs=1 refs=[11617812938] source=[Kit de réparation, module de tube d’aspiration] | article TecDoc=1 mais lié kType=0 → NON compatible |

### Structurels (catégorie SANS nodeId → fetch global tronqué — faible confiance)

Pollution oemSet par troncature 1000/N (non déterministe). Limitation connue, pas un bug de scoring.
Sur prod, la plupart de ces catégories ont un override nodeId → ne se reproduisent pas. À vérifier au cas par cas.

| Slug | kType | Produit | SKU | Réfs (provenance) | Preuve |
|---|---|---|---|---|---|
| lubrifiants-moteurs | 129833 (TOYOTA RAV 4 IV (_A4_) (cache ×1)) | 185 | 106376 | 0520000120:oem 0520000620:oem | nRefs=2 refs=[0520000120,0520000620] source=[Huile moteur] | article TecDoc=6 mais lié kType=0 → NON compatible |
| lubrifiants-moteurs | 129833 (TOYOTA RAV 4 IV (_A4_) (cache ×1)) | 186 | 106377 | 0520000120:oem 0520000620:oem | nRefs=2 refs=[0520000120,0520000620] source=[Huile moteur] | article TecDoc=6 mais lié kType=0 → NON compatible |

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
| filtres-air | 31136 | 3307 | SKU-1781035188908-2386 | 178010D030:oem |
| filtres-air | 31136 | 2057 | SKU-1781035188908-1136 | 178010M030:oem 1780121060:oem 178010M040:oem 1612496780:oem 1616368880:oem |
| filtres-air | 31136 | 2042 | SKU-1781035188908-1121 | 178010H010:oem |
| filtres-air | 31136 | 2697 | SKU-1781035188908-1776 | 178010H010:oem |
| filtres-air | 19634 | 366 | 31386 | 3C0129620:oem |
| filtres-air | 10929 | 137 | 100468 | 5Q0129620B:oem 5QM129620:oem 5Q0129620D:oem 2555162:oem |
| filtres-air | 10929 | 719 | LX3502 | 5Q0129620B:oem 5Q0129620D:oem 5QM129620:oem |
| filtres-air | 10929 | 1320 | SKU-1781035188908-399 | FA1130:oem |
| filtres-air | 5853 | 708 | LX1883 | 95519246:oem 93167904:oem 1654600Q1L:oem 1654600Q2G:oem 1654600Q3E:oem 1654600Q4C:oem 4420258:oem 4423824:oem 165462604R:oem 165465171R:oem 8200795348:oem 8660003757:oem 7485145004:oem |
| filtres-air | 5853 | 174 | 107277 | 4150940304:oem A4150940304:oem 4150940100:oem 1654600Q4D:oem 8200788425:oem 165462862R:oem 165465647R:oem 165469029R:oem |
| filtres-air | 19053 | 201 | 109136 | 1444FE:oem 1444VK:oem 1444PR:oem 1444PT:oem 1444FF:oem |
| filtres-air | 19053 | 340 | 40209 | 8200820859:oem |
| filtres-air | 19053 | 3675 | SKU-1781035188908-2754 | 1654600Q0D:oem |
| filtres-air | 19053 | 1689 | SKU-1781035188908-768 | 8200820859:oem |
| filtres-air | 19053 | 3086 | SKU-1781035188908-2165 | 1444FF:oem 1444VK:oem 1444FE:oem 1444PR:oem 1444PT:oem 9650608480:oem |
| filtres-air | 18691 | 2216 | SKU-1781035188908-1295 | 1780121050:oem |
| filtres-air | 14983 | 220 | SKU-1778850987979 | 68013676AA:oem A0000902651:oem 0000903751:oem 0000902651:oem A0000903751:oem 2E0129620D:oem 2E0129620B:oem |
| filtres-air | 14983 | 385 | E821L | 68013676AA:oem 0000902651:oem A0000902651:oem A0000903751:oem 0000903751:oem 2E0129620D:oem 2E0129620B:oem |
| filtres-air | 14983 | 4931 | LX1845 | 2E0129620B:oem 2E0129620D:oem 68013676AA:oem 0000902651:oem 0000903751:oem 0000905001:oem 902651:oem 903751:oem A0000902651:oem A0000903751:oem A0000905001:oem A9065280300:oem |
| filtres-air | 14983 | 233 | C43121 | 0000902651:oem 0000903751:oem A0000902651:oem A0000903751:oem 2E0129620B:oem 2E0129620D:oem |
| filtre-d-habitacle | 10878 | 332 | 36024 | 1609428180:oem 6447VX:oem 647990:oem |
| filtre-d-habitacle | 10878 | 2746 | SKU-1781035188908-1825 | 6479C2:oem 6447TJ:oem 6447NT:oem 6447KK:oem 6447TL:oem |
| filtre-d-habitacle | 10878 | 2571 | SKU-1781035188908-1650 | CU2245:oem |
| filtre-d-habitacle | 10878 | 4761 | SAK260252 | 9833351080:oem |
| filtre-d-habitacle | 10878 | 623 | E6902LC2 | 9833351080:oem |
| filtre-d-habitacle | 10878 | 2224 | SKU-1781035188908-1303 | 4407080:oem 95517359:oem 95528256:oem 272778859R:oem 2727900Q0A:oem 6000620027:oem |
| filtre-d-habitacle | 10878 | 3630 | SKU-1781035188908-2709 | 272779788R:oem 272778859R:oem 95517359:oem 4407080:oem 6000620028:oem |
| filtre-d-habitacle | 10878 | 2390 | SKU-1781035188908-1469 | CU2245:oem 6447HP:oem 6447KR:oem 6479A1:oem |
| filtre-d-habitacle | 10878 | 2180 | SKU-1781035188908-1259 | MF1455700380:oem C2Z6525:oem |
| filtre-d-habitacle | 10878 | 3017 | SKU-1781035188908-2096 | C2Z6525:oem MF1455700380:oem |
| filtre-d-habitacle | 106279 | 378 | 1987432413 | 1354953:oem 1452346:oem 1494691:oem 1713182:oem 4M5J19G244AA:oem 30676484:oem 30780377:oem |
| filtre-d-habitacle | 106279 | 630 | LAK220 | 1253220:oem 1315687:oem 1452344:oem 1494697:oem 1713180:oem 3M5H19G244AA:oem 3M5J19G244AA:oem 3M5J19G244AA3M:oem 3M5J19G244AAHF:oem 3M5J19G244ABHF:oem 306764840:oem 307803770:oem |
| filtre-d-habitacle | 106279 | 3736 | SKU-1781035188908-2815 | 272773277R:oem 272773974R:oem 272777968R:oem 272777764R:oem 272775FA0B:oem |
| filtre-d-habitacle | 106266 | 1454 | SKU-1781035188908-533 | 13271191:oem 1808246:oem |
| filtre-d-habitacle | 31567 | 219 | LAK307 | GS3L61148:oem |
| filtre-d-habitacle | 31567 | 400 | 22284 | 4F0819439B:oem |
| filtre-d-habitacle | 31567 | 404 | ADM52503 | GJ6A61P119B:oem GJ6A61P119A:oem GP6B61P11:oem GJ6A61P119C:oem GJ6A61P11A9A:oem GJ6B61P11:oem GJ6A61P11:oem GJ6A61P11A9B:oem GJ6A61P11A:oem EG2161P11:oem |
| filtre-d-habitacle | 31567 | 2889 | SKU-1781035188908-1968 | 9586061M00000:oem |
| filtre-d-habitacle | 31567 | 3030 | SKU-1781035188908-2109 | 4F0819439B:oem |
| filtre-d-habitacle | 31136 | 219 | LAK307 | GS3L61148:oem |
| filtre-d-habitacle | 31136 | 337 | 48465 | 5Q0819644A:oem 5Q0819644:oem |
| filtre-d-habitacle | 31136 | 400 | 22284 | 4F0819439B:oem |
| filtre-d-habitacle | 31136 | 404 | ADM52503 | GJ6A61P119B:oem GJ6A61P119A:oem GP6B61P11:oem GJ6A61P119C:oem GJ6A61P11A9A:oem GJ6B61P11:oem GJ6A61P11:oem GJ6A61P11A9B:oem GJ6A61P11A:oem EG2161P11:oem |
| filtre-d-habitacle | 31136 | 658 | LAK888 | JZW819653G:oem 5Q0819669:oem 5Q0819653:oem 65619100002:oem 5Q0819644A:oem |
| filtre-d-habitacle | 31136 | 2889 | SKU-1781035188908-1968 | 9586061M00000:oem |
| filtre-d-habitacle | 31136 | 3030 | SKU-1781035188908-2109 | 4F0819439B:oem |
| filtre-d-habitacle | 31136 | 356 | 39048 | 5Q0819653:oem 5Q0819669:oem 65619100002:oem JZW819653G:oem |
| filtre-d-habitacle | 31011 | 2782 | SKU-1781035188908-1861 | 1HO091800:oem |
| filtre-d-habitacle | 13163 | 3134 | SKU-1781035188908-2213 | 6Q0819653:oem |
| filtre-d-habitacle | 13163 | 2512 | SKU-1781035188908-1591 | 6Q0819653:oem 6Q0820367:oem 6Q0820367A:oem 6Q0820367B:oem |
| filtre-d-habitacle | 133255 | 2571 | SKU-1781035188908-1650 | 6447SQ:oem |
| filtre-d-habitacle | 133255 | 2390 | SKU-1781035188908-1469 | 6447HP:oem 6447KR:oem 6479A1:oem |
| filtre-d-habitacle | 133255 | 2180 | SKU-1781035188908-1259 | MF1455700380:oem C2Z6525:oem |
| filtre-d-habitacle | 133255 | 3017 | SKU-1781035188908-2096 | C2Z6525:oem MF1455700380:oem |
| filtre-d-habitacle | 10929 | 337 | 48465 | 5Q0819644A:oem 5Q0819644:oem 65619100000:oem 5QD819644C:oem |
| filtre-d-habitacle | 10929 | 658 | LAK888 | JZW819653G:oem 5Q0819669:oem 5Q0819653:oem 5Q0819644A:oem |
| filtre-d-habitacle | 10929 | 356 | 39048 | 5Q0819653:oem 5Q0819669:oem 2571990:oem VWN3CA18E269AA:oem JZW819653G:oem |
| filtre-d-habitacle | 5853 | 337 | 48465 | 65619100000:oem |
| filtre-d-habitacle | 5853 | 372 | 48540 | 272776811R:oem 272772520R:oem |
| filtre-d-habitacle | 5853 | 658 | LAK888 | 65619100002:oem |
| … | | | | (+771 lignes) |

## Gaps catalogue légitimes (0 résultat correct — pas d'action)

1565 couples (kType × catégorie) où l'affichage de 0 produit est CORRECT : aucune
réf du stock de la catégorie n'apparaît dans l'oemSet TecDoc du véhicule. Slugs concernés (96) :

- filtres-air
- plaquettes-de-frein
- filtres-carburant
- bras-de-suspension-et-composants-associs
- composants-de-direction
- barre-stabilisatrice-et-composants-associs
- composants-et-courroie-accessoire
- injecteur
- disques-de-frein
- compresseur-de-climatisation
- lubrifiants-moteurs
- amortisseur
- courroie-de-distribution
- joints-rotule-et-composants-associs
- kit-de-vidange-d-huile-pour-transmission-automatique
- joint-de-cache-culbuteurs
- support-moteur
- filtre-de-transmission-automatique
- composants-de-recirculation-des-gaz-d-chappement
- joint
- nettoyant-plastique
- liquides-de-transmission
- capteurs-relais-units-de-commande
- etrier-de-frein
- moteur
- tmoin-d-usure-plaquette-de-frein
- batterie
- coupelle-d-amortisseur
- roulement-de-roue-et-moyeu-de-roue
- pompe-eau-et-composants
- cardan
- arbres-de-transmission-et-diffrentiels
- liquide-de-refroidissement
- plaquettes-de-frein-de-stationnement
- cleaner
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
- condenseur-de-climatisation
- refroidisseur-d-huile
- cire
- nettoyant-de-climatisation
- adblue
- capteur-de-temprature-de-liquide-de-refroidissement-et-sonde-de-temprature-de-liquide-de-refroidissement
- silent-bloc-d-essieu
- courroie-refroidissement
- alternateur
- cble-de-frein-main
- poulie-d-alternateur-et-de-compresseur-de-climatisation
- pompe-de-lave-glace
- joint-de-queue-de-soupape
- durite-de-refroidissement
- rsistance-pulseur-d-air-habitacle
- boulons-de-roue
- joints-de-collecteur-d-echappement
- intercooler
- 1-durite-de-turbo
- bougie-de-prchauffage
- liquide-de-frein
- fluides-hydrauliques
- tambour-de-frein
- rservoirs-de-carburant-et-composants-associs
- efface-rayures
- nettoyant-pneu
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

88 catégories sans aucun faux positif / faux négatif / bug détecté :

- filtres-air
- filtre-d-habitacle
- plaquettes-de-frein
- filtres-huiles
- filtres-carburant
- composants-et-courroie-accessoire
- disques-de-frein
- compresseur-de-climatisation
- amortisseur
- courroie-de-distribution
- kit-de-vidange-d-huile-pour-transmission-automatique
- joint-de-cache-culbuteurs
- support-moteur
- filtre-de-transmission-automatique
- composants-de-recirculation-des-gaz-d-chappement
- joint
- nettoyant-plastique
- liquides-de-transmission
- capteurs-relais-units-de-commande
- etrier-de-frein
- moteur
- tmoin-d-usure-plaquette-de-frein
- batterie
- coupelle-d-amortisseur
- roulement-de-roue-et-moyeu-de-roue
- pompe-eau-et-composants
- cardan
- arbres-de-transmission-et-diffrentiels
- liquide-de-refroidissement
- plaquettes-de-frein-de-stationnement
- cleaner
- kit-de-rparation-trier-de-frein
- joint-d-tanchit-vilebrequin
- capteur-abs
- botier-de-filtre-huile
- carter-de-distribution
- joint-spi-diffrentiel
- lave-glace
- thermostat-d-eau-et-botier-du-thermostat
- rcepteur-d-embrayage
- composants-d-embrayage
- vase-d-expansion-liquide-de-refroidissement
- soufflet-de-cardan
- kit-d-embrayage-et-volant-moteur
- nettoyant-frein
- composants-lectriques-de-la-climatisation
- joint-d-tanchit-arbre-cames
- condenseur-de-climatisation
- refroidisseur-d-huile
- cire
- nettoyant-de-climatisation
- adblue
- capteur-de-temprature-de-liquide-de-refroidissement-et-sonde-de-temprature-de-liquide-de-refroidissement
- silent-bloc-d-essieu
- courroie-refroidissement
- alternateur
- cble-de-frein-main
- poulie-d-alternateur-et-de-compresseur-de-climatisation
- pompe-de-lave-glace
- joint-de-queue-de-soupape
- durite-de-refroidissement
- rsistance-pulseur-d-air-habitacle
- boulons-de-roue
- joints-de-collecteur-d-echappement
- intercooler
- 1-durite-de-turbo
- bougie-de-prchauffage
- liquide-de-frein
- fluides-hydrauliques
- tambour-de-frein
- rservoirs-de-carburant-et-composants-associs
- efface-rayures
- nettoyant-pneu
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

**Caractère systémique.** 25 produits distincts sont concernés ; plusieurs
apparaissent sur **plusieurs véhicules** de l'échantillon → ils polluraient aussi d'autres
véhicules hors échantillon partageant la même réf OE. Détail par produit :

| Produit | SKU | Titre | #kTypes touchés | kTypes |
|---|---|---|---|---|
| 45 | 1417203SX | 14-17203-SX STELLOX steering rack boot !  | 9 | 10878, 106279, 106266, 31011, 19634, 16658, 10929, 5853, 57393 |
| 4827 | 818048110 | Biellette de barre stabilisatrice FAG 818 0481 1 | 6 | 106279, 106266, 145525, 31011, 16658, 19053 |
| 4845 | 38822 | Biellette de barre stabilisatrice FEBI BILSTEIN  | 6 | 106279, 106266, 145525, 31011, 16658, 19053 |
| 4717 | 19397 | Biellette de barre stabilisatrice FEBI BILSTEIN  | 6 | 106266, 145525, 16658, 5853, 19053, 57393 |
| 78 | 5700196SX | 57-00196-SX STELLOX front lower control arm ! | 1 | 10878 |
| 73 | 5702339SX | 57-02339-SX STELLOX front control arm !  | 1 | 19634 |
| 76 | 5702342SX | 57-02342-SX STELLOX front control arm !  | 1 | 19634 |
| 75 | 5700197SX | 57-00197-SX STELLOX front lower control arm !  | 1 | 133255 |
| 42 | 57-00237A-SX | 57-00237A-SX STELLOX front upper control arm | 1 | 14983 |
| 65 | 5100804SX | 51-00804-SX STELLOX tie rod end ! | 1 | 133255 |
| 66 | 5100805SX | 51-00805-SX STELLOX tie rod end ! | 1 | 133255 |
| 5025 | 4324901 | Biellette de barre stabilisatrice LEMFÖRDER 4324 | 1 | 10878 |
| 4877 | 3201001 | Biellette de barre stabilisatrice LEMFÖRDER 3201 | 1 | 106279 |
| 140 | 1006150011 | Silent bloc de barre stabilisatrice MEYLE 100 61 | 1 | 14983 |
| 4977 | 38536 | Silent bloc de barre stabilisatrice FEBI BILSTEI | 1 | 14983 |
| 4815 | TC1923 | Biellette de barre stabilisatrice DELPHI TC1923 | 1 | 14983 |
| 4903 | 883690 | Pièce du système à rampe commune ELRING 883.690 | 1 | 31011 |
| 185 | 106376 | 8100 X-CLEAN + 5W30 1L  106376 | 1 | 45231 |
| 186 | 106377 | 8100 X-CLEAN + 5W30 5L 106377 | 1 | 45231 |
| 60 | 5210085SX | 52-10085-SX STELLOX ball joint !  | 1 | 18691 |
| 5017 | 422010710 | Culbuteur, distribution INA 422 0107 10 | 1 | 131250 |
| 4957 | 900081 | Soufflet de protection amortisseur SACHS 900 081 | 1 | 10878 |
| 4708 | 940003 | Soufflet de protection amortisseur KYB 940003 | 1 | 131250 |
| 58 | 0610209SX | 06-10209-SX STELLOX starter !  | 1 | 5853 |
| 727 | 714132200 | oint d'étanchéité, collecteur d'admission REINZ  | 1 | 31011 |

**Correctif A — ciblé, immédiat, sûr (recommandé pour la livraison).**
`ProductKtypeOverride { status: 'incompatible' }` pour chaque couple (produit, kType) ci-dessous.
Précis, zéro risque de faux négatif. Limite : ne couvre que les couples testés (re-balayer
périodiquement, ou compléter via le mécanisme B). **NON appliqué — décision en attente.**

<details><summary>48 overrides incompatible proposés (productId × kType)</summary>

| productId | kTypeNumber | slug | réf(s) à l'origine du faux match |
|---|---|---|---|
| 78 | 10878 | bras-de-suspension-et-composants-associs | 3520V2, 1610938080 |
| 73 | 19634 | bras-de-suspension-et-composants-associs | 5N0407152 |
| 76 | 19634 | bras-de-suspension-et-composants-associs | 5N0407151 |
| 75 | 133255 | bras-de-suspension-et-composants-associs | 3520V2 |
| 42 | 14983 | bras-de-suspension-et-composants-associs | 8K0407505N |
| 45 | 10878 | composants-de-direction | 4F0422831 |
| 45 | 106279 | composants-de-direction | 4F0422831 |
| 45 | 106266 | composants-de-direction | 4F0422831 |
| 45 | 31011 | composants-de-direction | 4F0422831 |
| 45 | 19634 | composants-de-direction | 4F0422831 |
| 45 | 16658 | composants-de-direction | 4F0422831 |
| 65 | 133255 | composants-de-direction | 381789, 381776 |
| 66 | 133255 | composants-de-direction | 381788, 381775 |
| 45 | 10929 | composants-de-direction | 4F0422831 |
| 45 | 5853 | composants-de-direction | 4F0422831 |
| 45 | 57393 | composants-de-direction | 4F0422831 |
| 5025 | 10878 | barre-stabilisatrice-et-composants-associs | 517857, 9670239580 |
| 4877 | 106279 | barre-stabilisatrice-et-composants-associs | 1469208, 1734686 |
| 4827 | 106279 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4845 | 106279 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4717 | 106266 | barre-stabilisatrice-et-composants-associs | 508778 |
| 4827 | 106266 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4845 | 106266 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4717 | 145525 | barre-stabilisatrice-et-composants-associs | 508778 |
| 4827 | 145525 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4845 | 145525 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4827 | 31011 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4845 | 31011 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4717 | 16658 | barre-stabilisatrice-et-composants-associs | 508778 |
| 4827 | 16658 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4845 | 16658 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4717 | 5853 | barre-stabilisatrice-et-composants-associs | 508778 |
| 4717 | 19053 | barre-stabilisatrice-et-composants-associs | 508778 |
| 4827 | 19053 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 4845 | 19053 | barre-stabilisatrice-et-composants-associs | 546180002R |
| 140 | 14983 | barre-stabilisatrice-et-composants-associs | 2E0411041E |
| 4977 | 14983 | barre-stabilisatrice-et-composants-associs | 2E0511413G |
| 4815 | 14983 | barre-stabilisatrice-et-composants-associs | 9063201789, 2E0411317C |
| 4717 | 57393 | barre-stabilisatrice-et-composants-associs | 508778 |
| 4903 | 31011 | injecteur | 059130519 |
| 185 | 45231 | lubrifiants-moteurs | 83212365933 |
| 186 | 45231 | lubrifiants-moteurs | 83212365933 |
| 60 | 18691 | joints-rotule-et-composants-associs | 352830 |
| 5017 | 131250 | culbuteur | SU001A3049 |
| 4957 | 10878 | kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension | 503370, 525431 |
| 4708 | 131250 | kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension | 9063230292, A9063230292 |
| 58 | 5853 | dmarreur | 9688268480 |
| 727 | 31011 | composants-de-l-admission | 11617812938 |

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
