## Audit transversal nodeIds — 2026-06-29

### Résumé
- Total catégories figées auditées : 89 (overrides non vides) + 7 troncatures `[]` intentionnelles
- kTypes de test : 12 (32870/L/596f, 59067/V/666f, 106635/V/656f, 119579/L/560f, 15644/L/523f, 20418/P/203f⚠éparse, 11200/L/272f⚠éparse, 7069/V/506f, 29747/P/256f⚠éparse, 15965/L/601f, 23383/V/599f, 31537/V/556f)
- Catégories avec gap dur (aucun nodeId figé présent) sur ≥1 segment : 49
- Catégories OK tous segments testés : 40
- Catégories universelles (hors TecDoc, skip) : 3 (lubrifiants, nettoyant-et-absorbant, pneus-jantes-et-accessoires)

### Catégories avec nodeId figé absent sur certains segments (gap dur)

| Slug | NodeId figé | kType | Segment | NodeId alternatif détecté | Stock prod |
|---|---|---|---|---|---|
| composants-lectriques-de-la-climatisation | 100243 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Arrière de la voiture) | 3 |
| rservoirs-de-carburant-et-composants-associs | 101760, 103089 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) | ∅ (Barre de connexion / composants) | 1 |
| rservoirs-de-carburant-et-composants-associs | 101760, 103089 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Barre de connexion / composants) | 1 |
| rservoirs-de-carburant-et-composants-associs | 101760, 103089 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Barre de connexion / composants) | 1 |
| rservoirs-de-carburant-et-composants-associs | 101760, 103089 | 7069 | Audi A4 B8 2.0 TDI (premium) | 102731 (Trappe à carburant/composants) | 1 |
| rservoirs-de-carburant-et-composants-associs | 101760, 103089 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Barre de connexion / composants) | 1 |
| rservoirs-de-carburant-et-composants-associs | 101760, 103089 | 31537 | RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) | 102731 (Trappe à carburant/composants) | 1 |
| compresseur-de-climatisation | 100354, 100391 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Barre de suspension) | 16 |
| condenseur-de-climatisation | 100355 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Barre de suspension) | 2 |
| joint-spi-diffrentiel | 100580 | 32870 | Mercedes Sprinter 216 CDI (LCV) | 100379 (Couvercle de remplissage d'huile/joint) | 5 |
| joint-spi-diffrentiel | 100580 | 59067 | VW Golf VII 1.6 TDI (VL VW) | 100379 (Couvercle de remplissage d'huile/joint) | 5 |
| joint-spi-diffrentiel | 100580 | 106635 | VW Passat B8 2.0 TDI (VL VW) | 100379 (Couvercle de remplissage d'huile/joint) | 5 |
| joint-spi-diffrentiel | 100580 | 119579 | Mercedes Sprinter 219 CDI (réf freeze) | 100379 (Couvercle de remplissage d'huile/joint) | 5 |
| joint-spi-diffrentiel | 100580 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) | ∅ (Joint) | 5 |
| joint-spi-diffrentiel | 100580 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Joint) | 5 |
| joint-spi-diffrentiel | 100580 | 7069 | Audi A4 B8 2.0 TDI (premium) | 100379 (Couvercle de remplissage d'huile/joint) | 5 |
| joint-spi-diffrentiel | 100580 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Joint) | 5 |
| joint-spi-diffrentiel | 100580 | 15965 | MERCEDES-BENZ MERCEDES-BENZ SPRINTER 3,5-t Fourgon (B906) (cache ×2) | 100379 (Couvercle de remplissage d'huile/joint) | 5 |
| joint-spi-diffrentiel | 100580 | 31537 | RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) | 100379 (Couvercle de remplissage d'huile/joint) | 5 |
| cble-de-frein-main | 100635 | 59067 | VW Golf VII 1.6 TDI (VL VW) | 100006, 100032, 100027, 100807, 100035, 100626, 100627, 102224, 100034, 102248, 102244, 102225, 102208, 100029, 100026, 100030, 100025 (Dispositif de freinage, Disque de frein, Étrier de frein, Étrier de frein / support d'étrier, Flexibles de frein, Frein à disque, Frein à tambour, Frein de haute performance, Freins de stationnement, Interrupteur des feux de freins, Kit de freins, Kit de freins de haute performance, Liquide de frein, Liquide de frein/Filtre déshydratant, Maître-cylindre de frein, Plaquette de frein, Servofrein) | 2 |
| cble-de-frein-main | 100635 | 20418 | Renault Mégane III 1.5 dCi (Renault) | 100006, 100032, 100027, 100807, 100035, 100626, 100627, 102964, 100034, 100031, 102244, 102208, 100026, 100030, 100033 (Dispositif de freinage, Disque de frein, Étrier de frein, Étrier de frein / support d'étrier, Flexibles de frein, Frein à disque, Frein à tambour, Freins de stationnement, Freins de stationnement, Garniture/machoire de frein, Kit de freins, Liquide de frein, Maître-cylindre de frein, Plaquette de frein, Tambour de frein) | 2 |
| cble-de-frein-main | 100635 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | 100006, 100032, 100027, 100807, 100035, 100626, 100627, 102964, 100034, 100031, 102248, 102208, 100030 (Dispositif de freinage, Disque de frein, Étrier de frein, Étrier de frein / support d'étrier, Flexibles de frein, Frein à disque, Frein à tambour, Freins de stationnement, Freins de stationnement, Garniture/machoire de frein, Interrupteur des feux de freins, Liquide de frein, Plaquette de frein) | 2 |
| pompe-de-lave-glace | 100135 | 20418 | Renault Mégane III 1.5 dCi (Renault) | 100133, 100199, 100091 (Balai d'essuie-glace / raclette, Crémaillère de direction/pompe, Pompe à eau) | 2 |
| pompe-de-lave-glace | 100135 | 11200 | BMW Série 3 E90 320d (premium) | 100133, 100199, 100091, 100039 (Balai d'essuie-glace / raclette, Crémaillère de direction/pompe, Pompe à eau, Pompe à vide) | 2 |
| silent-bloc-d-essieu | 706086 | 119579 | Mercedes Sprinter 219 CDI (réf freeze) | 100400, 100587, 100207, 706380, 100212, 100013 (Entraînement des essieux, Fusée d'essieu, Fusée d'essieu / kit de réparation, Outils spéciaux suspension d’essieu/guidage des roues/roues, Support d'essieu / arbre d'essieu / fixation, Suspension d'essieu/Guidage des roues/Roues) | 2 |
| silent-bloc-d-essieu | 706086 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) | 100400, 100587, 100207, 100212, 100013 (Entraînement des essieux, Fusée d'essieu, Fusée d'essieu / kit de réparation, Support d'essieu / arbre d'essieu / fixation, Suspension d'essieu/Guidage des roues/Roues) | 2 |
| silent-bloc-d-essieu | 706086 | 20418 | Renault Mégane III 1.5 dCi (Renault) | 100013 (Suspension d'essieu/Guidage des roues/Roues) | 2 |
| silent-bloc-d-essieu | 706086 | 11200 | BMW Série 3 E90 320d (premium) | 100803, 100013 (Bout d'essieu, Suspension d'essieu/Guidage des roues/Roues) | 2 |
| silent-bloc-d-essieu | 706086 | 7069 | Audi A4 B8 2.0 TDI (premium) | 100803, 100585, 100400, 100212, 100761, 100013 (Bout d'essieu, Corps de l'essieu, Entraînement des essieux, Support d'essieu / arbre d'essieu / fixation, Support d'essieu/cadre auxiliaire, Suspension d'essieu/Guidage des roues/Roues) | 2 |
| silent-bloc-d-essieu | 706086 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | 100400, 100013 (Entraînement des essieux, Suspension d'essieu/Guidage des roues/Roues) | 2 |
| silent-bloc-d-essieu | 706086 | 23383 | PEUGEOT PEUGEOT 308 I (4A_, 4C_) (cache ×2) | 100803, 100585, 100400, 100587, 100207, 100212, 100761, 100013 (Bout d'essieu, Corps de l'essieu, Entraînement des essieux, Fusée d'essieu, Fusée d'essieu / kit de réparation, Support d'essieu / arbre d'essieu / fixation, Support d'essieu/cadre auxiliaire, Suspension d'essieu/Guidage des roues/Roues) | 2 |
| silent-bloc-d-essieu | 706086 | 31537 | RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) | 100803, 100585, 100400, 100587, 100207, 100588, 100212, 100761, 100013 (Bout d'essieu, Corps de l'essieu, Entraînement des essieux, Fusée d'essieu, Fusée d'essieu / kit de réparation, Pivot de fusée d'essieu, Support d'essieu / arbre d'essieu / fixation, Support d'essieu/cadre auxiliaire, Suspension d'essieu/Guidage des roues/Roues) | 2 |
| courroie-de-distribution | 100085, 100453 | 7069 | Audi A4 B8 2.0 TDI (premium) | 100411 (Chaîne de distribution) | 16 |
| courroie-de-distribution | 100085, 100453 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | 104314 (Tendeurs de courroies) | 16 |
| joints-rotule-et-composants-associs | 100581 | 7069 | Audi A4 B8 2.0 TDI (premium) | ∅ (Accessoires/Composants) | 15 |
| filtre-de-transmission-automatique | 100240 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) | 100238 (Boîte de vitesses) | 13 |
| filtre-de-transmission-automatique | 100240 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Filtre de direction) | 13 |
| climatisation | 100243 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ () | 0 |
| dmarreur | 100359, 100353 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ () | 4 |
| capteurs-relais-units-de-commande | 100307 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Ampoule de feu clignotant) | 12 |
| joint | 100321 | 20418 | Renault Mégane III 1.5 dCi (Renault) | 100490 (Joint) | 12 |
| joint | 100321 | 11200 | BMW Série 3 E90 320d (premium) | 100490 (Joint) | 12 |
| joint | 100321 | 23383 | PEUGEOT PEUGEOT 308 I (4A_, 4C_) (cache ×2) | 101855 (Joint) | 12 |
| arbres-de-transmission-et-diffrentiels | 100062 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Pièces de transmission de direction) | 7 |
| injecteur | 102800, 102799 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ () | 31 |
| kit-de-rparation-trier-de-frein | 102244 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | 100027, 100807 (Étrier de frein, Étrier de frein / support d'étrier) | 6 |
| kit-d-embrayage-et-volant-moteur | 100051 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Câble d'embrayage) | 3 |
| kit-d-embrayage-et-volant-moteur | 100051 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Circuit électrique du moteur) | 3 |
| filtre-d-habitacle | 100346 | 20418 | Renault Mégane III 1.5 dCi (Renault) | 100253, 100005, 100260, 100384, 100261, 100259, 100470, 100591, 706725 (Boîtier/filtre à carburant, Filtre, Filtre à air, Filtre à air / carter, Filtre à carburant, Filtre à huile, Filtre à huile, Filtre de direction, Filtre hydraulique) | 215 |
| rcepteur-d-embrayage | 100079 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | 100050 (Embrayage/composants) | 4 |
| kit-de-vidange-d-huile-pour-transmission-automatique | 103475, 706914 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) | ∅ (Ampoules pour feux de stop) | 16 |
| kit-de-vidange-d-huile-pour-transmission-automatique | 103475, 706914 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Ampoules pour feux de stop) | 16 |
| kit-de-vidange-d-huile-pour-transmission-automatique | 103475, 706914 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Ampoules pour feux de stop) | 16 |
| kit-de-vidange-d-huile-pour-transmission-automatique | 103475, 706914 | 7069 | Audi A4 B8 2.0 TDI (premium) | ∅ (Ampoules pour feux de stop) | 16 |
| kit-de-vidange-d-huile-pour-transmission-automatique | 103475, 706914 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Arbre de transmission) | 16 |
| kit-de-vidange-d-huile-pour-transmission-automatique | 103475, 706914 | 23383 | PEUGEOT PEUGEOT 308 I (4A_, 4C_) (cache ×2) | 706877 (Jeu de pièces pour vidange) | 16 |
| kit-de-vidange-d-huile-pour-transmission-automatique | 103475, 706914 | 31537 | RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) | ∅ (Ampoules pour feux de stop) | 16 |
| vase-d-expansion-liquide-de-refroidissement | 100112 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Liquide de frein) | 4 |
| vase-d-expansion-liquide-de-refroidissement | 100112 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Joint d'eau de refroidissement) | 4 |
| pulseur-d-air | 100349 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Filtre à air) | 0 |
| pulseur-d-air | 100349 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Filtre à air) | 0 |
| electricit | 100708 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) | ∅ () | 0 |
| electricit | 100708 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ () | 0 |
| electricit | 100708 | 11200 | BMW Série 3 E90 320d (premium) | ∅ () | 0 |
| electricit | 100708 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ () | 0 |
| botier-de-filtre-huile | 100472 | 20418 | Renault Mégane III 1.5 dCi (Renault) | 100259, 100470 (Filtre à huile, Filtre à huile) | 5 |
| botier-de-filtre-huile | 100472 | 11200 | BMW Série 3 E90 320d (premium) | 100259, 100470 (Filtre à huile, Filtre à huile) | 5 |
| alternateur | 100350 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ () | 2 |
| poulie-damper-vilebrequin | 100759 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) | ∅ (Carter de vilebrequin) | 1 |
| poulie-damper-vilebrequin | 100759 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Carter de vilebrequin) | 1 |
| poulie-damper-vilebrequin | 100759 | 7069 | Audi A4 B8 2.0 TDI (premium) | ∅ (Carter de vilebrequin) | 1 |
| poulie-damper-vilebrequin | 100759 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Carter de vilebrequin) | 1 |
| compresseur-de-suspension-pneumatique | 101884, 100340 | 59067 | VW Golf VII 1.6 TDI (VL VW) | ∅ (Barre de suspension) | 1 |
| compresseur-de-suspension-pneumatique | 101884, 100340 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) | ∅ (Barre de suspension) | 1 |
| compresseur-de-suspension-pneumatique | 101884, 100340 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Barre de suspension) | 1 |
| compresseur-de-suspension-pneumatique | 101884, 100340 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Coupelle de suspension/d'amortisseur) | 1 |
| compresseur-de-suspension-pneumatique | 101884, 100340 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Barre de suspension) | 1 |
| compresseur-de-suspension-pneumatique | 101884, 100340 | 23383 | PEUGEOT PEUGEOT 308 I (4A_, 4C_) (cache ×2) | ∅ (Barre de suspension) | 1 |
| compresseur-de-suspension-pneumatique | 101884, 100340 | 31537 | RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) | ∅ (Barre de suspension) | 1 |
| plaquettes-de-frein-de-stationnement | 100034, 102964 | 11200 | BMW Série 3 E90 320d (premium) | 100030 (Plaquette de frein) | 7 |
| dtendeur-de-climatisation | 100243 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Barre de suspension) | 1 |
| pompe-lave-phare | 100342 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) | 100199, 100251, 100717, 100091, 100135, 100492, 100476, 102803, 102450, 100039 (Crémaillère de direction/pompe, Pompe / accessoires, Pompe à carburant, Pompe à eau, Pompe-à-eau / essuie-glaces, Pompe à huile, Pompe à huile et pièces de montage, Pompe à injection/pompe à haute pression, Pompe à vide, Pompe à vide) | 1 |
| pompe-lave-phare | 100342 | 20418 | Renault Mégane III 1.5 dCi (Renault) | 100199, 100091 (Crémaillère de direction/pompe, Pompe à eau) | 1 |
| pompe-lave-phare | 100342 | 11200 | BMW Série 3 E90 320d (premium) | 100199, 100091, 100039 (Crémaillère de direction/pompe, Pompe à eau, Pompe à vide) | 1 |
| pompe-lave-phare | 100342 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | 100199, 100091, 100135, 100476 (Crémaillère de direction/pompe, Pompe à eau, Pompe-à-eau / essuie-glaces, Pompe à huile et pièces de montage) | 1 |
| composants-de-l-admission | 100386, 100494 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Barre de connexion / composants) | 3 |
| composants-de-l-admission | 100386, 100494 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Barre de connexion / composants) | 3 |
| composants-de-l-admission | 100386, 100494 | 7069 | Audi A4 B8 2.0 TDI (premium) | ∅ (Barre de connexion / composants) | 3 |
| composants-de-l-admission | 100386, 100494 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Barre de connexion / composants) | 3 |
| composants-de-recirculation-des-gaz-d-chappement | 100791, 100542 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Barre de connexion / composants) | 11 |
| composants-de-recirculation-des-gaz-d-chappement | 100791, 100542 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Barre de connexion / composants) | 11 |
| poulie-d-alternateur-et-de-compresseur-de-climatisation | 102239, 104330 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Carter d'huile et pièces de montage) | 2 |
| poulie-d-alternateur-et-de-compresseur-de-climatisation | 102239, 104330 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Carter d'huile et pièces de montage) | 2 |
| poulie-d-alternateur-et-de-compresseur-de-climatisation | 102239, 104330 | 7069 | Audi A4 B8 2.0 TDI (premium) | ∅ (Carter d'huile et pièces de montage) | 2 |
| poulie-d-alternateur-et-de-compresseur-de-climatisation | 102239, 104330 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Carter d'huile et pièces de montage) | 2 |
| cardan | 100062, 100805, 100703 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ () | 7 |
| batterie | 100042 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ () | 9 |
| support-moteur | 100538 | 20418 | Renault Mégane III 1.5 dCi (Renault) | 100754, 100003, 100807, 100002, 706215, 100590 (Circuit électrique du moteur, Distribution moteur, Étrier de frein / support d'étrier, Moteur, Radiateur pour moteur électrique, Support du balancier) | 14 |
| support-moteur | 100538 | 11200 | BMW Série 3 E90 320d (premium) | 100754, 100003, 100807, 100002 (Circuit électrique du moteur, Distribution moteur, Étrier de frein / support d'étrier, Moteur) | 14 |
| vrin-de-coffre | 100862, 102697, 100507 | 119579 | Mercedes Sprinter 219 CDI (réf freeze) | ∅ (Appareils de commande) | 0 |
| vrin-de-coffre | 100862, 102697, 100507 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Barre de suspension) | 0 |
| vrin-de-coffre | 100862, 102697, 100507 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Appareils de commande) | 0 |
| vrin-de-coffre | 100862, 102697, 100507 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Arbre de transmission) | 0 |
| vrin-de-capot | 101783, 100184, 101654, 100746, 105584 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Barre de suspension) | 1 |
| vrin-de-capot | 101783, 100184, 101654, 100746, 105584 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Appareils de commande) | 1 |
| vrin-de-capot | 101783, 100184, 101654, 100746, 105584 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Arbre de transmission) | 1 |
| durite-de-turbo | 100100 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Barre de suspension) | 0 |
| durite-de-turbo | 100100 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Appareils de commande) | 0 |
| durite-de-turbo | 100100 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Arbre de transmission) | 0 |
| amortisseur | 100121 | 20418 | Renault Mégane III 1.5 dCi (Renault) | 100371 (Coupelle de suspension/d'amortisseur) | 17 |
| amortisseur | 100121 | 11200 | BMW Série 3 E90 320d (premium) | 100371 (Coupelle de suspension/d'amortisseur) | 17 |
| carter-de-distribution | 100401 | 20418 | Renault Mégane III 1.5 dCi (Renault) | 100514 (Carter de vilebrequin) | 5 |
| carter-de-distribution | 100401 | 11200 | BMW Série 3 E90 320d (premium) | 100514 (Carter de vilebrequin) | 5 |
| carter-de-distribution | 100401 | 31537 | RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) | 100514 (Carter de vilebrequin) | 5 |
| culbuteur | 100424 | 11200 | BMW Série 3 E90 320d (premium) | ∅ () | 6 |
| culbuteur | 100424 | 31537 | RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) | ∅ () | 6 |
| botier-papillon | 102339, 100704, 102796 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) | ∅ () | 1 |
| botier-papillon | 102339, 100704, 102796 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ () | 1 |
| botier-papillon | 102339, 100704, 102796 | 11200 | BMW Série 3 E90 320d (premium) | ∅ () | 1 |
| botier-papillon | 102339, 100704, 102796 | 7069 | Audi A4 B8 2.0 TDI (premium) | ∅ () | 1 |
| intercooler | 100393 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ () | 2 |
| intercooler | 100393 | 11200 | BMW Série 3 E90 320d (premium) | ∅ () | 2 |
| intercooler | 100393 | 7069 | Audi A4 B8 2.0 TDI (premium) | ∅ () | 2 |
| intercooler | 100393 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ () | 2 |
| collecteur-d-admission | 100386, 100494 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Joint de collecteur d'admission) | 1 |
| collecteur-d-admission | 100386, 100494 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Joint de collecteur d'admission) | 1 |
| collecteur-d-admission | 100386, 100494 | 7069 | Audi A4 B8 2.0 TDI (premium) | 100715 (Collecteur) | 1 |
| collecteur-d-admission | 100386, 100494 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) | ∅ (Joint de collecteur d'admission) | 1 |
| pompe-huile-et-ses-composants | 100492, 105494, 100476 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Carter d'huile et pièces de montage) | 1 |
| pompe-huile-et-ses-composants | 100492, 105494, 100476 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Carter d'huile et pièces de montage) | 1 |
| rsistance-pulseur-d-air-habitacle | 100349 | 20418 | Renault Mégane III 1.5 dCi (Renault) | ∅ (Alimentation en air) | 2 |
| rsistance-pulseur-d-air-habitacle | 100349 | 11200 | BMW Série 3 E90 320d (premium) | ∅ (Filtre à air pour habitacle) | 2 |

### Catégories partielles (certains nodeId figés présents, d'autres absents — fonctionne via l'union, priorité basse)

| Slug | NodeId figé | kType | Segment |
|---|---|---|---|
| rservoirs-de-carburant-et-composants-associs | 101760, 103089 | 32870 | Mercedes Sprinter 216 CDI (LCV) |
| rservoirs-de-carburant-et-composants-associs | 101760, 103089 | 119579 | Mercedes Sprinter 219 CDI (réf freeze) |
| rservoirs-de-carburant-et-composants-associs | 101760, 103089 | 15965 | MERCEDES-BENZ MERCEDES-BENZ SPRINTER 3,5-t Fourgon (B906) (cache ×2) |
| rservoirs-de-carburant-et-composants-associs | 101760, 103089 | 23383 | PEUGEOT PEUGEOT 308 I (4A_, 4C_) (cache ×2) |
| roulement-de-roue-et-moyeu-de-roue | 100578, 100579 | 11200 | BMW Série 3 E90 320d (premium) |
| tmoin-d-usure-plaquette-de-frein | 100030, 100631 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) |
| tmoin-d-usure-plaquette-de-frein | 100030, 100631 | 20418 | Renault Mégane III 1.5 dCi (Renault) |
| tmoin-d-usure-plaquette-de-frein | 100030, 100631 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) |
| tmoin-d-usure-plaquette-de-frein | 100030, 100631 | 23383 | PEUGEOT PEUGEOT 308 I (4A_, 4C_) (cache ×2) |
| tmoin-d-usure-plaquette-de-frein | 100030, 100631 | 31537 | RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) |
| barre-stabilisatrice-et-composants-associs | 100573, 100210 | 119579 | Mercedes Sprinter 219 CDI (réf freeze) |
| barre-stabilisatrice-et-composants-associs | 100573, 100210 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) |
| barre-stabilisatrice-et-composants-associs | 100573, 100210 | 20418 | Renault Mégane III 1.5 dCi (Renault) |
| barre-stabilisatrice-et-composants-associs | 100573, 100210 | 11200 | BMW Série 3 E90 320d (premium) |
| barre-stabilisatrice-et-composants-associs | 100573, 100210 | 7069 | Audi A4 B8 2.0 TDI (premium) |
| barre-stabilisatrice-et-composants-associs | 100573, 100210 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) |
| barre-stabilisatrice-et-composants-associs | 100573, 100210 | 15965 | MERCEDES-BENZ MERCEDES-BENZ SPRINTER 3,5-t Fourgon (B906) (cache ×2) |
| compresseur-de-climatisation | 100354, 100391 | 11200 | BMW Série 3 E90 320d (premium) |
| compresseur-de-climatisation | 100354, 100391 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) |
| composants-et-courroie-accessoire | 100431, 100432, 100630 | 11200 | BMW Série 3 E90 320d (premium) |
| courroie-de-distribution | 100085, 100453 | 32870 | Mercedes Sprinter 216 CDI (LCV) |
| courroie-de-distribution | 100085, 100453 | 119579 | Mercedes Sprinter 219 CDI (réf freeze) |
| courroie-de-distribution | 100085, 100453 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) |
| courroie-de-distribution | 100085, 100453 | 15965 | MERCEDES-BENZ MERCEDES-BENZ SPRINTER 3,5-t Fourgon (B906) (cache ×2) |
| embrayage-bote-de-vitesse | 100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909 | 32870 | Mercedes Sprinter 216 CDI (LCV) |
| embrayage-bote-de-vitesse | 100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909 | 59067 | VW Golf VII 1.6 TDI (VL VW) |
| embrayage-bote-de-vitesse | 100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909 | 106635 | VW Passat B8 2.0 TDI (VL VW) |
| embrayage-bote-de-vitesse | 100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909 | 119579 | Mercedes Sprinter 219 CDI (réf freeze) |
| embrayage-bote-de-vitesse | 100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909 | 15644 | Peugeot 308 II 1.6 BlueHDi (PSA) |
| embrayage-bote-de-vitesse | 100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909 | 20418 | Renault Mégane III 1.5 dCi (Renault) |
| embrayage-bote-de-vitesse | 100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909 | 11200 | BMW Série 3 E90 320d (premium) |
| embrayage-bote-de-vitesse | 100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909 | 7069 | Audi A4 B8 2.0 TDI (premium) |
| embrayage-bote-de-vitesse | 100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909 | 29747 | Ford Transit Custom 2.2 TDCi (LCV 2) |
| embrayage-bote-de-vitesse | 100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909 | 15965 | MERCEDES-BENZ MERCEDES-BENZ SPRINTER 3,5-t Fourgon (B906) (cache ×2) |
| embrayage-bote-de-vitesse | 100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909 | 23383 | PEUGEOT PEUGEOT 308 I (4A_, 4C_) (cache ×2) |
| embrayage-bote-de-vitesse | 100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909 | 31537 | RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) |
| composants-de-direction | 100199, 100012, 100594, 100591 | 59067 | VW Golf VII 1.6 TDI (VL VW) |
| composants-de-direction | 100199, 100012, 100594, 100591 | 106635 | VW Passat B8 2.0 TDI (VL VW) |
| composants-de-direction | 100199, 100012, 100594, 100591 | 119579 | Mercedes Sprinter 219 CDI (réf freeze) |
| composants-de-direction | 100199, 100012, 100594, 100591 | 11200 | BMW Série 3 E90 320d (premium) |
| … | (+121 lignes) | | |

### Catégories OK (nodeId présent sur tous les segments testés)

- rservoir-de-liquide-de-direction-assiste
- capteur-de-temprature-de-liquide-de-refroidissement-et-sonde-de-temprature-de-liquide-de-refroidissement
- roulement-de-roue-et-moyeu-de-roue
- tmoin-d-usure-plaquette-de-frein
- barre-stabilisatrice-et-composants-associs
- coupelle-d-amortisseur
- pompe-eau-et-composants
- composants-et-courroie-accessoire
- filtres-air
- filtres-carburant
- filtres-huiles
- embrayage-bote-de-vitesse
- plaquettes-de-frein
- bras-de-suspension-et-composants-associs
- composants-de-direction
- freinage
- suspension
- disques-de-frein
- etrier-de-frein
- thermostat-d-eau-et-botier-du-thermostat
- metteur-d-embrayage
- composants-d-embrayage
- direction
- courroie-refroidissement
- carrosserie
- soufflet-de-cardan
- amortissement
- crmaillre-de-direction
- moteur
- joint-d-tanchit-vilebrequin
- joint-d-tanchit-arbre-cames
- systme-d-essuie-glaces
- rservoir-lave-glace
- joint-de-queue-de-soupape
- joint-de-cache-culbuteurs
- durite-de-refroidissement
- ressort-d-amortisseur
- kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension
- bouchons-de-vidange
- balai-d-essuie-glace

### Troncatures `[]` intentionnelles (gaps TecDoc connus, pas de nodeId)

- refroidisseur-d-huile
- capteur-abs
- filtration
- essieu-diffrentiel-transmission
- joints-homocintiques-et-composants-associs
- commande-ventilateur-lectrique-refroidissement-du-moteur
- dtendeur-systme-rampe-commune

### Réconciliation catégories visibles vs DB
- Total catégories DB : 120
- showOnHome=true : 20
- avec ≥1 produit actif en stock : 91
- masquées (showOnHome=false OU stock=0) : 115

<details><summary>Détail catégories masquées (raison)</summary>

| Slug | showOnHome | stock | parentId |
|---|---|---|---|
| 1-durite-de-turbo | false | 1 | 156 |
| filtres-air | false | 338 | 35 |
| filtres-carburant | false | 151 | 35 |
| filtres-huiles | false | 171 | 35 |
| filtration | true | 0 | — |
| essieu-diffrentiel-transmission | true | 0 | — |
| roulement-de-roue-et-moyeu-de-roue | false | 8 | 70 |
| liquides-de-transmission | false | 11 | 40 |
| courroie-de-distribution | false | 16 | 56 |
| composants-et-courroie-accessoire | false | 29 | 56 |
| embrayage-bote-de-vitesse | true | 0 | — |
| barre-stabilisatrice-et-composants-associs | false | 31 | 72 |
| plaquettes-de-frein | false | 195 | 48 |
| joints-rotule-et-composants-associs | false | 15 | 72 |
| bras-de-suspension-et-composants-associs | false | 51 | 72 |
| joints-homocintiques-et-composants-associs | false | 0 | 70 |
| climatisation | true | 0 | — |
| commande-ventilateur-lectrique-refroidissement-du-moteur | false | 0 | 81 |
| dmarreur | false | 4 | 86 |
| composants-de-direction | false | 34 | 138 |
| capteurs-relais-units-de-commande | false | 12 | 86 |
| joint | false | 12 | 90 |
| arbres-de-transmission-et-diffrentiels | false | 7 | 70 |
| injecteur | false | 31 | 90 |
| freinage | true | 0 | — |
| suspension | true | 0 | — |
| disques-de-frein | false | 20 | 48 |
| lubrifiants | true | 0 | — |
| kit-de-rparation-trier-de-frein | false | 6 | 48 |
| capteur-abs | false | 5 | 48 |
| etrier-de-frein | false | 11 | 48 |
| lubrifiants-moteurs | false | 17 | 40 |
| liquide-de-frein | false | 1 | 40 |
| fluides-hydrauliques | false | 1 | 40 |
| liquide-de-refroidissement | false | 7 | 40 |
| adblue | false | 2 | 40 |
| lave-glace | false | 4 | 40 |
| capteur-de-temprature-de-liquide-de-refroidissement-et-sonde-de-temprature-de-liquide-de-refroidissement | false | 2 | 56 |
| kit-d-embrayage-et-volant-moteur | false | 3 | 62 |
| pompe-eau-et-composants | false | 8 | 56 |
| filtre-d-habitacle | false | 215 | 35 |
| thermostat-d-eau-et-botier-du-thermostat | false | 4 | 56 |
| metteur-d-embrayage | false | 0 | 62 |
| rcepteur-d-embrayage | false | 4 | 62 |
| composants-d-embrayage | false | 4 | 62 |
| vase-d-expansion-liquide-de-refroidissement | false | 4 | 56 |
| pulseur-d-air | false | 0 | 80 |
| electricit | true | 0 | — |
| silent-bloc-d-essieu | false | 2 | 72 |
| direction | true | 0 | — |
| botier-de-filtre-huile | false | 5 | 35 |
| carrosserie | true | 0 | — |
| rservoirs-de-carburant-et-composants-associs | false | 1 | 104 |
| soufflet-de-cardan | false | 4 | 70 |
| amortissement | true | 0 | — |
| pneus-jantes-et-accessoires | true | 0 | — |
| oil-additives | false | 0 | 40 |
| nettoyant-plastique | false | 1 | 130 |
| alternateur | false | 2 | 86 |
| nettoyant-frein | false | 3 | 130 |
| composants-lectriques-de-la-climatisation | false | 3 | 80 |
| poulie-damper-vilebrequin | false | 1 | 90 |
| crmaillre-de-direction | false | 0 | 138 |
| plaquettes-de-frein-de-stationnement | false | 7 | 48 |
| dtendeur-de-climatisation | false | 1 | 80 |
| nettoyant-et-absorbant | true | 0 | — |
| cble-de-frein-main | false | 2 | 48 |
| pompe-lave-phare | false | 1 | 98 |
| huile-pour-compresseur | false | 1 | 40 |
| compresseur-de-suspension-pneumatique | false | 1 | 72 |
| composants-de-l-admission | false | 3 | 90 |
| joint-d-tanchit-vilebrequin | false | 6 | 90 |
| composants-de-recirculation-des-gaz-d-chappement | false | 11 | 90 |
| tmoin-d-usure-plaquette-de-frein | false | 10 | 48 |
| joint-d-tanchit-arbre-cames | false | 3 | 90 |
| poulie-d-alternateur-et-de-compresseur-de-climatisation | false | 2 | 86 |
| systme-d-essuie-glaces | true | 0 | — |
| cardan | false | 7 | 70 |
| compresseur-de-climatisation | false | 16 | 80 |
| batterie | false | 9 | 86 |
| condenseur-de-climatisation | false | 2 | 80 |
| rservoir-lave-glace | false | 0 | 98 |
| support-moteur | false | 14 | 90 |
| pompe-de-lave-glace | false | 2 | 98 |
| vrin-de-coffre | false | 0 | 104 |
| vrin-de-capot | false | 1 | 104 |
| joint-de-queue-de-soupape | false | 2 | 90 |
| joint-de-cache-culbuteurs | false | 15 | 90 |
| durite-de-turbo | false | 0 | 112 |
| amortisseur | false | 17 | 115 |
| carter-de-distribution | false | 5 | 90 |
| culbuteur | false | 6 | 90 |
| botier-papillon | false | 1 | 90 |
| durite-de-refroidissement | false | 2 | 56 |
| ressort-d-amortisseur | false | 0 | 115 |
| coupelle-d-amortisseur | false | 9 | 115 |
| kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension | false | 5 | 115 |
| collecteur-d-admission | false | 1 | 90 |
| refroidisseur-d-huile | false | 3 | 90 |
| bouchons-de-vidange | false | 1 | 90 |
| pompe-huile-et-ses-composants | false | 1 | 90 |
| balai-d-essuie-glace | false | 1 | 98 |
| rsistance-pulseur-d-air-habitacle | false | 2 | 56 |
| boulons-de-roue | false | 2 | 122 |
| dtendeur-systme-rampe-commune | false | 1 | 90 |
| joint-spi-diffrentiel | false | 5 | 70 |
| embrayage-magntique | false | 1 | 80 |
| ressort-lames-arrire | false | 0 | 72 |
| joints-de-collecteur-d-echappement | false | 2 | 90 |
| composants-pour-la-suralimentation | true | 0 | — |
| Turbo | false | 0 | 156 |
| joint-de-turbo | false | 1 | 156 |
| lectrovanne-de-turbo | false | 0 | 156 |
| capteur-de-pression-de-suralimentation | false | 0 | 156 |
| intercooler | false | 2 | 156 |

</details>

### Statut FINAL des 8 catégories post-freeze (re-vérif live 2026-06-30)

> ⚠️ La re-vérification live a INVALIDÉ 2 suggestions de l'audit heuristique (nœuds
> sémantiquement faux) — corrigées via le `genericArticle` réel du produit en stock.

| Slug | Stock prod | NodeId audit (heuristique) | NodeId RÉEL (genericArticle produit) | Statut final |
|---|---|---|---|---|
| **embrayage-magntique** | 1 | ~~100054,100079,100050,100051~~ (embrayage-**boîte**, FAUX) | **100354** "Compresseur/composants" (NRF 380154 = embrayage magnétique clim, generic 1236) | ✅ **override [100354]** (101 art. Sprinter) |
| **joint-de-turbo** | 1 | ~~100682~~ "Joint de **carburant**" (FAUX) | **100244, 100392** "Joint de turbocompresseur" (FA1 411-529, generic 3729) | ✅ **override [100244,100392]** (16 art. Sprinter) |
| **joints-de-collecteur-d-echappement** | 2 | 100231 | 100231 "Joint de collecteur d'échappement" | ✅ **override [100231]** (session préc., régression OK : 2 produits matchent) |
| ressort-lames-arrire | **0** | 100810 | — | ⏸️ **stock=0** → laissé au fallback dynamique (documenté, pas un oubli) |
| lectrovanne-de-turbo | **0** | ∅ | — | ⏸️ **stock=0** → laissé au fallback dynamique |
| capteur-de-pression-de-suralimentation | **0** | ∅ | — | ⏸️ **stock=0** → laissé au fallback dynamique |
| turbo | — | — | — | ⛔ **non-sujet** : slug nu absent de la DB (slugs réels : durite-de-turbo, joint-de-turbo, lectrovanne-de-turbo) |

**Bilan :** 3 overrides figés (embrayage-magntique, joint-de-turbo, joints-de-collecteur),
3 stock=0 documentés, 1 non-sujet, 1 déjà résolu. Aucune catégorie ne reste en état ambigu.
Leçon : ne jamais figer un override sur les seuls scores heuristiques de l'audit — toujours
confirmer via le `genericArticle` du produit réel en stock (2/8 suggestions étaient fausses).

### SLUG_SYNONYMS morts (clé sans catégorie DB correspondante)

- `filtre-dhabitacle` → orphelin, à supprimer de SLUG_SYNONYMS
- `composants-dembrayage` → orphelin, à supprimer de SLUG_SYNONYMS

### Analyse & corrections retenues

Les 49 catégories en "gap dur" ont été examinées une par une. La grande majorité
sont des **faux positifs** et ne justifient AUCUNE modification d'override global :
- **N/A par véhicule** : nodeId légitimement absent car la pièce n'existe pas pour ce véhicule
  (ex: `courroie-de-distribution` 100085/100453 absent sur Audi A4 B8 → moteur à **chaîne**, pas courroie ;
  `joint-spi-diffrentiel` absent sur les tractions sans différentiel séparé).
- **kTypes à données éparses** (<400 facettes : 20418, 11200, 29747) → gaps artefacts.
- **Alternatives heuristiques bruitées** : la colonne "NodeId alternatif" vient de scoreFacetsToNodeIds
  (même logique que le fallback runtime) et est souvent imprécise (ex: `amortisseur`→"Coupelle",
  `joint-spi`→"Couvercle de remplissage d'huile"). À ne PAS appliquer en aveugle.

Le **fallback dynamique runtime** (déjà en prod) couvre les vrais cas par véhicule à la volée,
avec log NODEID_FALLBACK pour enrichissement curé — c'est la voie sûre vs polluer les overrides globaux.

**Corrections appliquées dans ce commit** (vérifiées, sûres) :
1. `joints-de-collecteur-d-echappement` → ajout override `[100231]` "Joint de collecteur d'échappement"
   (post-freeze sans override ; 10-12 articles sur LCV+VL : 32870=11, 7069=12, 59067=10, 119579=10 ; stock prod=2).
2. SLUG_SYNONYMS morts supprimés : `filtre-dhabitacle`, `composants-dembrayage` (orphelins DB confirmés).

Candidats heuristiques sur kTypes fiables (≥400 facettes) — documentés, NON appliqués (à valider manuellement) :

| Slug | kType/segment | NodeId figé | Alternative heuristique | Stock |
|---|---|---|---|---|
| rservoirs-de-carburant-et-composants-associs | 7069 Audi A4 B8 2.0 TDI (premium) | 101760, 103089 | 102731 | 1 |
| rservoirs-de-carburant-et-composants-associs | 31537 RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) | 101760, 103089 | 102731 | 1 |
| joint-spi-diffrentiel | 32870 Mercedes Sprinter 216 CDI (LCV) | 100580 | 100379 | 5 |
| joint-spi-diffrentiel | 59067 VW Golf VII 1.6 TDI (VL VW) | 100580 | 100379 | 5 |
| joint-spi-diffrentiel | 106635 VW Passat B8 2.0 TDI (VL VW) | 100580 | 100379 | 5 |
| joint-spi-diffrentiel | 119579 Mercedes Sprinter 219 CDI (réf freeze) | 100580 | 100379 | 5 |
| joint-spi-diffrentiel | 7069 Audi A4 B8 2.0 TDI (premium) | 100580 | 100379 | 5 |
| joint-spi-diffrentiel | 15965 MERCEDES-BENZ MERCEDES-BENZ SPRINTER 3,5-t Fourgon (B906) (cache ×2) | 100580 | 100379 | 5 |
| joint-spi-diffrentiel | 31537 RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) | 100580 | 100379 | 5 |
| cble-de-frein-main | 59067 VW Golf VII 1.6 TDI (VL VW) | 100635 | 100006, 100032, 100027, 100807, 100035, 100626, 100627, 102224, 100034, 102248, 102244, 102225, 102208, 100029, 100026, 100030, 100025 | 2 |
| silent-bloc-d-essieu | 119579 Mercedes Sprinter 219 CDI (réf freeze) | 706086 | 100400, 100587, 100207, 706380, 100212, 100013 | 2 |
| silent-bloc-d-essieu | 15644 Peugeot 308 II 1.6 BlueHDi (PSA) | 706086 | 100400, 100587, 100207, 100212, 100013 | 2 |
| silent-bloc-d-essieu | 7069 Audi A4 B8 2.0 TDI (premium) | 706086 | 100803, 100585, 100400, 100212, 100761, 100013 | 2 |
| silent-bloc-d-essieu | 23383 PEUGEOT PEUGEOT 308 I (4A_, 4C_) (cache ×2) | 706086 | 100803, 100585, 100400, 100587, 100207, 100212, 100761, 100013 | 2 |
| silent-bloc-d-essieu | 31537 RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) | 706086 | 100803, 100585, 100400, 100587, 100207, 100588, 100212, 100761, 100013 | 2 |
| courroie-de-distribution | 7069 Audi A4 B8 2.0 TDI (premium) | 100085, 100453 | 100411 | 16 |
| filtre-de-transmission-automatique | 15644 Peugeot 308 II 1.6 BlueHDi (PSA) | 100240 | 100238 | 13 |
| joint | 23383 PEUGEOT PEUGEOT 308 I (4A_, 4C_) (cache ×2) | 100321 | 101855 | 12 |
| kit-de-vidange-d-huile-pour-transmission-automatique | 23383 PEUGEOT PEUGEOT 308 I (4A_, 4C_) (cache ×2) | 103475, 706914 | 706877 | 16 |
| pompe-lave-phare | 15644 Peugeot 308 II 1.6 BlueHDi (PSA) | 100342 | 100199, 100251, 100717, 100091, 100135, 100492, 100476, 102803, 102450, 100039 | 1 |
| carter-de-distribution | 31537 RENAULT RENAULT MEGANE III Grandtour (KZ0/1) (cache ×1) | 100401 | 100514 | 5 |
| collecteur-d-admission | 7069 Audi A4 B8 2.0 TDI (premium) | 100386, 100494 | 100715 | 1 |

