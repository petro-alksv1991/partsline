# STOCK_AUDIT.md — audit du stock (lecture seule)

DB DigitalOcean. 5062 produits. Aucune modification.

## 1) Schéma Product
Champs scalaires : `id, sku(unique), slug(unique), description, currency, createdAt, isActive,
code, crossCode, price(Decimal), title, updatedAt, longDescription, quantityStore, quantityStock, categoryId`.
Relations : category, images, orderItems, cartItems, invoiceItems, repairOrderParts, ktypeOverrides, riskFlag.

- **Champ marque : AUCUN** (la marque n'existe que dans `title`, texte libre).
- **Champ EAN/GTIN : AUCUN.**
- Références disponibles : `sku` (n° article fournisseur), `code`, `crossCode` (liste OE, séparée `[,;\r\n]`).

## 2) Répartition
- **SKU total : 5062**
- SKU avec ≥1 crossCode : **5006** (98.9%)
- crossCodes distincts (normalisés) au total : 709275 · moyenne par SKU à crossCode : 141.7
- SKU Shafer (`SKU-1781035188908-*`) : **3696** (73.0%) · autres : 1366

Distribution du nb de crossCodes par SKU :

| # crossCodes | 0 | 1 | 2 | 3-5 | 6-10 | 11-20 | 21+ |
|---|---|---|---|---|---|---|---|
| SKU | 56 | 104 | 18 | 79 | 133 | 261 | 4411 |

## 3) Qualité des crossCodes (échantillon 200 SKU → 800 réfs uniques testées, TecDoc searchType=1 exact)
- **Reconnues par TecDoc : 80 (10.0%)**
- Inconnues : 720 (90.0%)
- Erreurs réseau (non tranché) : 0
- Format suspect : **86 (10.8%)** — dont espaces=35, lettre O (vs 0)=53, longueur<5=11

## 4) Doublons (SKU partageant ≥80% de leurs crossCodes)
- Paires quasi-doublons : **813** · SKU impliqués : **1374**
- (méthode : index inversé, réfs partagées par >80 SKU ignorées comme bruit multi-fit ; overlap = |A∩B|/max(|A|,|B|))

Exemples :
- SKU-1781035188908-1894 ↔ SKU-1781035188908-2301 (208/210 = 99%)
- SKU-1781035188908-1894 ↔ SKU-1781035188908-2489 (208/209 = 100%)
- SKU-1781035188908-1894 ↔ SKU-1781035188908-2992 (208/209 = 100%)
- SKU-1781035188908-2301 ↔ SKU-1781035188908-2489 (208/210 = 99%)
- SKU-1781035188908-2301 ↔ SKU-1781035188908-2992 (208/210 = 99%)
- SKU-1781035188908-2489 ↔ SKU-1781035188908-2992 (208/209 = 100%)
- SKU-1781035188908-1901 ↔ SKU-1781035188908-2515 (315/318 = 99%)
- SKU-1781035188908-1691 ↔ SKU-1781035188908-879 (238/242 = 98%)
- SKU-1781035188908-1003 ↔ SKU-1781035188908-2026 (758/769 = 99%)
- SKU-1781035188908-1323 ↔ SKU-1781035188908-3055 (150/152 = 99%)
- SKU-1781035188908-1265 ↔ SKU-1781035188908-3126 (106/114 = 93%)
- SKU-1781035188908-2409 ↔ SKU-1781035188908-3100 (115/124 = 93%)
- SKU-1781035188908-101 ↔ SKU-1781035188908-1331 (157/176 = 89%)
- SKU-1781035188908-1098 ↔ SKU-1781035188908-2281 (722/875 = 83%)
- SKU-1781035188908-1253 ↔ SKU-1781035188908-490 (620/622 = 100%)
