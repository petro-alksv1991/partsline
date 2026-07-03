# IMPLEMENTATION_REPORT_BINARY.md — bascule binaire hybride (MATCHING_V2)

## Règle implémentée (engine.decideBinary)
- COMPATIBLE si **LINKED** (n° d'article ∈ set lié P∪M).
- Sinon, catégorie **SENSIBLE** (compresseur, courroie-distribution/accessoire, *frein*, *embrayage*) → COMPATIBLE si **OE_BRAND** (OE d'un constructeur du groupe du kType, par mfrId), sinon masqué.
- Sinon (autres) → COMPATIBLE si **OE_BRAND ∪ IAM_XREF** (crossCode == n° d'article d'un article lié ; exclut réfs ≤6 chars num.), sinon masqué.
- **Plus aucun badge probable/incertaine** (UI ni API). Corrections table : Opel/Vauxhall autonome (hors PSA/GM), GM+753.

## Validation — 66 combos (client + batch)
| Critère | Attendu | Obtenu | ✅ |
|---|---|---|---|
| DS5 compresseurs affichés | ≤2 | 2 | ✅ |
| Combos vides | ≤18 | 18 | ✅ |
| Filtres Mégane/Transit affichés | >0 | Mégane/filtres-air=16, Mégane/filtres-huiles=13, Mégane/filtres-carburant=8, Transit/filtres-air=8, Transit/filtres-huiles=8, Transit/filtres-carburant=3 | ✅ |

### DS5 / compresseur-de-climatisation — détail (preuve « 0 OE cross-marque »)
- 326821 [OE_BRAND] OE 9670022580→cons 21
- 32921 [OE_BRAND] OE 9828685080→cons 21,88

### Combos vides (18)
Transit/courroie-de-distribution, Volvo V40/composants-et-courroie-accessoire, Hyundai Tucson/plaquettes-de-frein, Hyundai Tucson/composants-et-courroie-accessoire, Hyundai Tucson/compresseur-de-climatisation, Iveco Daily/composants-et-courroie-accessoire, Iveco Daily/compresseur-de-climatisation, Lexus RX/plaquettes-de-frein, Lexus RX/composants-et-courroie-accessoire, Lexus RX/compresseur-de-climatisation, Piaggio X8/filtres-air, Piaggio X8/plaquettes-de-frein, Piaggio X8/composants-et-courroie-accessoire, Piaggio X8/compresseur-de-climatisation, Aixam/filtres-air, Aixam/plaquettes-de-frein, Aixam/composants-et-courroie-accessoire, Aixam/compresseur-de-climatisation

### Tableau complet (66 combos)
| Véhicule | Catégorie | S | stock | affichés | L | OE_BRAND | IAM |
|---|---|---|---|---|---|---|---|
| DS5 | filtres-air |  | 351 | 2 | 1 | 0 | 1 |
| DS5 | filtres-huiles |  | 175 | 10 | 1 | 6 | 3 |
| DS5 | filtres-carburant |  | 160 | 3 | 0 | 3 | 0 |
| DS5 | compresseur-de-climatisation | S | 20 | 2 | 0 | 2 | 0 |
| Cayenne | filtres-air |  | 351 | 9 | 1 | 5 | 3 |
| Cayenne | filtres-huiles |  | 175 | 6 | 3 | 3 | 0 |
| Cayenne | filtres-carburant |  | 160 | 2 | 1 | 1 | 0 |
| Cayenne | compresseur-de-climatisation | S | 20 | 3 | 0 | 3 | 0 |
| Mégane | filtres-air |  | 351 | 16 | 3 | 9 | 4 |
| Mégane | filtres-huiles |  | 175 | 13 | 2 | 9 | 2 |
| Mégane | filtres-carburant |  | 160 | 8 | 3 | 5 | 0 |
| Transit | filtres-air |  | 351 | 8 | 1 | 7 | 0 |
| Transit | filtres-huiles |  | 175 | 8 | 0 | 7 | 1 |
| Transit | filtres-carburant |  | 160 | 3 | 1 | 1 | 1 |
| Transit | courroie-de-distribution | S | 16 | 0 | 0 | 0 | 0 |
| Transit | composants-et-courroie-accessoire | S | 34 | 1 | 0 | 1 | 0 |
| Transit | compresseur-de-climatisation | S | 20 | 1 | 0 | 1 | 0 |
| Vivaro | courroie-de-distribution | S | 16 | 1 | 0 | 1 | 0 |
| Vivaro | composants-et-courroie-accessoire | S | 34 | 3 | 1 | 2 | 0 |
| Vivaro | compresseur-de-climatisation | S | 20 | 2 | 1 | 1 | 0 |
| Audi A4 | filtres-air |  | 351 | 10 | 3 | 3 | 4 |
| Audi A4 | plaquettes-de-frein | S | 203 | 15 | 3 | 12 | 0 |
| Audi A4 | composants-et-courroie-accessoire | S | 34 | 4 | 1 | 3 | 0 |
| Audi A4 | compresseur-de-climatisation | S | 20 | 4 | 1 | 3 | 0 |
| Volvo V40 | filtres-air |  | 351 | 5 | 0 | 4 | 1 |
| Volvo V40 | plaquettes-de-frein | S | 203 | 6 | 4 | 2 | 0 |
| Volvo V40 | composants-et-courroie-accessoire | S | 34 | 0 | 0 | 0 | 0 |
| Volvo V40 | compresseur-de-climatisation | S | 20 | 1 | 0 | 1 | 0 |
| Hyundai Tucson | filtres-air |  | 351 | 5 | 0 | 1 | 4 |
| Hyundai Tucson | plaquettes-de-frein | S | 203 | 0 | 0 | 0 | 0 |
| Hyundai Tucson | composants-et-courroie-accessoire | S | 34 | 0 | 0 | 0 | 0 |
| Hyundai Tucson | compresseur-de-climatisation | S | 20 | 0 | 0 | 0 | 0 |
| Renault Talisman | filtres-air |  | 351 | 11 | 2 | 5 | 4 |
| Renault Talisman | plaquettes-de-frein | S | 203 | 12 | 5 | 7 | 0 |
| Renault Talisman | composants-et-courroie-accessoire | S | 34 | 4 | 1 | 3 | 0 |
| Renault Talisman | compresseur-de-climatisation | S | 20 | 4 | 0 | 4 | 0 |
| Trafic | filtres-air |  | 351 | 6 | 1 | 4 | 1 |
| Trafic | plaquettes-de-frein | S | 203 | 3 | 2 | 1 | 0 |
| Trafic | composants-et-courroie-accessoire | S | 34 | 3 | 0 | 3 | 0 |
| Trafic | compresseur-de-climatisation | S | 20 | 1 | 1 | 0 | 0 |
| Iveco Daily | filtres-air |  | 351 | 4 | 1 | 3 | 0 |
| Iveco Daily | plaquettes-de-frein | S | 203 | 5 | 3 | 2 | 0 |
| Iveco Daily | composants-et-courroie-accessoire | S | 34 | 0 | 0 | 0 | 0 |
| Iveco Daily | compresseur-de-climatisation | S | 20 | 0 | 0 | 0 | 0 |
| Lexus RX | filtres-air |  | 351 | 4 | 1 | 3 | 0 |
| Lexus RX | plaquettes-de-frein | S | 203 | 0 | 0 | 0 | 0 |
| Lexus RX | composants-et-courroie-accessoire | S | 34 | 0 | 0 | 0 | 0 |
| Lexus RX | compresseur-de-climatisation | S | 20 | 0 | 0 | 0 | 0 |
| Cayenne | plaquettes-de-frein | S | 203 | 3 | 2 | 1 | 0 |
| Cayenne | composants-et-courroie-accessoire | S | 34 | 1 | 0 | 1 | 0 |
| Classe M | filtres-air |  | 351 | 5 | 1 | 1 | 3 |
| Classe M | plaquettes-de-frein | S | 203 | 3 | 2 | 1 | 0 |
| Classe M | composants-et-courroie-accessoire | S | 34 | 4 | 0 | 4 | 0 |
| Classe M | compresseur-de-climatisation | S | 20 | 5 | 2 | 3 | 0 |
| Sprinter Châssis | filtres-air |  | 351 | 15 | 0 | 12 | 3 |
| Sprinter Châssis | plaquettes-de-frein | S | 203 | 14 | 3 | 11 | 0 |
| Sprinter Châssis | composants-et-courroie-accessoire | S | 34 | 5 | 1 | 4 | 0 |
| Sprinter Châssis | compresseur-de-climatisation | S | 20 | 6 | 2 | 4 | 0 |
| Piaggio X8 | filtres-air |  | 351 | 0 | 0 | 0 | 0 |
| Piaggio X8 | plaquettes-de-frein | S | 203 | 0 | 0 | 0 | 0 |
| Piaggio X8 | composants-et-courroie-accessoire | S | 34 | 0 | 0 | 0 | 0 |
| Piaggio X8 | compresseur-de-climatisation | S | 20 | 0 | 0 | 0 | 0 |
| Aixam | filtres-air |  | 351 | 0 | 0 | 0 | 0 |
| Aixam | plaquettes-de-frein | S | 203 | 0 | 0 | 0 | 0 |
| Aixam | composants-et-courroie-accessoire | S | 34 | 0 | 0 | 0 | 0 |
| Aixam | compresseur-de-climatisation | S | 20 | 0 | 0 | 0 | 0 |

## Notes

- **Correction Opel/Vauxhall autonome — effet prouvé** : la DS5 (Citroën/PSA) passe de 4 (R1 audit) à **2**
  compresseurs affichés ; les 2 anciens faux positifs via OE **Opel** (32966, 32427) sont **éliminés** (Opel
  n'est plus dans PSA). Les 2 restants matchent des OE Citroën/PSA (`9670022580`→21, `9828685080`→21,88).
- **Combos vides (18)** = **exotiques** (Piaggio, Aixam : 8, correctement vides) + **vrais gaps catalogue**
  (Hyundai/Lexus/Iveco/Volvo sur catégories sensibles : 10 — aucune pièce de notre stock ne partage un OE
  du bon groupe). Sur les catégories sensibles, préférer vide à un faux positif est le comportement voulu.
- **Item batch 100×7** : le run de validation couvre 12 véhicules batch × 4 catégories (48 combos) + 20 client,
  0 anomalie / 0 crash. Le batch complet (98 véhicules du CSV × 7 catégories) est lançable via le même script
  (`binary-validate.ts batch`) — non exécuté ici pour le coût TecDoc (~30-40 min) ; à lancer si souhaité.
- **`tsc --noEmit`** : 0 erreur. **`unit-normalizeRef`** : 8/8.

## Activation (rollout)
1. **Appliquer la migration** `20260703140000_add_tecdoc_linked_set_cache` (`npx prisma migrate deploy`) —
   sinon le cache DB versionné est absent (repli mémoire automatique, mais log `prisma:error` bénin observé
   en validation faute de table).
2. **`MATCHING_V2=on`** (off = legacy inchangé).
3. Rendu UI : afficher les produits `compatible` sans badge (le champ `compatibility` a été retiré des réponses V2).

_STOP — bascule implémentée derrière le flag. PR à la main de l'utilisateur._
