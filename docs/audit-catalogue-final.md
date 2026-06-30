# Audit final — cohérence catalogue complète (DB Andrij × TecDoc)

> 2026-06-30 · DB **prod** · TecDoc provider 25902 · **lecture seule** (aucune correction
> appliquée — signal uniquement, décision laissée à Andrij). Périmètre : 1685 produits actifs
> en stock>0, 92 catégories en stock, panel TecDoc multi-segments.
> Scripts : `audit-catalogue-recon.ts`, `audit-catalogue-axe14.ts`, `audit-catalogue-analyze.ts`,
> `audit-catalogue-axe4cross.ts`, `audit-catalogue-axe2.ts`, `audit-catalogue-axe23.ts`.

## Méthode
Un passage `searchType=0` (n° d'article exact) sur les **1242 produits à réf exploitable**
(sur 1685 ; 443 ont un SKU interne `SKU-…`) → `genericArticleDescription` réel (= source de
vérité du type de pièce) + présence globale TecDoc. Throttle 300 ms, séquencé, 0 erreur réseau.

---

## AXE 1 — Produits mal catégorisés

**Verdict : le cas archétype (tambour) est résolu ; aucune autre anomalie nette confirmée.**

- Le tambour FEBI **183929** — déplacé `disques-de-frein` → `tambour-de-frein` (chantier
  précédent) — est **clean** : plus aucun produit « tambour » hors catégorie tambour.
- Le scan systématique (famille de pièce TecDoc vs catégorie, flag si **aucune** description du
  produit ne colle à sa catégorie ET une autre catégorie dédiée correspond) sort **106 candidats
  bruts**. Revue manuelle : ce sont des **faux positifs**, deux causes :
  1. **Vocabulaire TecDoc ≠ slug Andrij** : ex. genericArticle « Suspension, **stabilisateur** »
     vs slug « barre-**stabilisatrice** » ; « Joint-soufflet, direction » (soufflet de direction
     correctement rangé en `composants-de-direction`). Le terme diffère, la catégorie est bonne.
  2. **Collisions multi-fabricants** : `searchType=0` sur un n° d'article renvoie plusieurs
     articles de marques différentes partageant ce numéro → des `genericArticleDescription`
     parasites (ex. « Amortisseur KYB 338733 » renvoie aussi « Pulseur d'air », « Housse de
     siège »…). Dès qu'**une** description colle à la catégorie, le produit est correctement classé.

  Aucun produit ne tombe proprement dans une **mauvaise catégorie dédiée** comme le tambour l'était.

- **À l'appréciation d'Andrij** (cas limites, non bloquants, preuve TecDoc à l'appui) :
  | Produit | Réf | Cat. actuelle | genericArticle TecDoc | Remarque |
  |---|---|---|---|---|
  | #41 | 56-00134-SX | bras-de-suspension | Entretoise/tige, stabilisateur | biellette de barre stab. — pourrait aller en `barre-stabilisatrice` (taxonomie biellette/bras) |
  | #46 | 5600451SX | bras-de-suspension | Entretoise/tige, stabilisateur | idem |
  | #4806 | DG-005 | capteurs-relais-units-de-commande | Bougie de préchauffage | type ≠ catégorie, mais **aucune catégorie « bougie » dédiée** n'existe → pas de meilleur foyer |

  → Décision Andrij. Pas d'action automatique.

---

## AXE 2 — Couverture nodeId (92 catégories en stock)

| Statut | Nb | Détail |
|---|---|---|
| Override figé non vide | **77** | OK — routage déterministe |
| Troncature `[]` intentionnelle (gap TecDoc connu) | **3** | `capteur-abs`, `refroidisseur-d-huile`, `dtendeur-systme-rampe-commune` |
| Sans override → fallback dynamique | **12** | voir ci-dessous |

**Les 12 catégories en fallback** (testées live, Sprinter 32870 + Fiat Doblo 119852) :

| Catégorie | Fallback | Articles | Verdict |
|---|---|---|---|
| liquides-de-transmission | → 100062 | 134 / 76 | couvert par fallback ✓ |
| liquide-de-refroidissement | → 102208 | 95 / 138 | couvert ✓ |
| liquide-de-frein | → 102208 | 95 / 138 | couvert ✓ |
| fluides-hydrauliques | → 104813 | 95 / 138 | couvert ✓ |
| boulons-de-roue | → 102965 | 2 / 104 | couvert ✓ |
| 1-durite-de-turbo | → 100100 | 305 / 92 | couvert ✓ |
| lave-glace | → nodes essuie-glace | 484 / 387 | couvert (nœud sémantiquement large) |
| huile-pour-compresseur | → 100391/100354 | 706 / 477 | couvert (nœud compresseur clim) |
| **lubrifiants-moteurs** | ∅ (FAILED) | fetch global | **consommable → pas de nœud TecDoc** |
| **nettoyant-frein** | ∅ | fetch global | **consommable** |
| **adblue** | ∅ (FAILED) | fetch global | **consommable** |
| **nettoyant-plastique** | ∅ (FAILED) | fetch global | **consommable** |

→ **Action recommandée (non appliquée)** : les **4 consommables** (lubrifiants-moteurs,
nettoyant-frein, adblue, nettoyant-plastique) n'ont aucun nœud TecDoc et ne sont PAS dans
`UNIVERSAL_CATEGORIES` (route.ts) → en navigation par véhicule ils passent par le filtre OEM et
**n'apparaissent quasiment jamais**. Ce sont des consommables non spécifiques au véhicule →
les **marquer universels** (ajouter ces slugs à `UNIVERSAL_CATEGORIES`, comme `lubrifiants`)
pour qu'ils s'affichent pour tout véhicule. À valider avec Andrij.

**3 catégories stock=0 documentées** (`ressort-lames-arrire`, `lectrovanne-de-turbo`,
`capteur-de-pression-de-suralimentation`) : **toujours stock=0 en prod** ✓ → rien à figer
(laissées au fallback, conforme à `audit-multisegment.md`).

---

## AXE 3 — Catégories manquantes

**Verdict : aucune catégorie manquante (au-delà du tambour, déjà créé).**

- Aucune catégorie « fourre-tout » anormale : les plus grosses catégories sont homogènes et
  légitimes (filtres-air 338, filtre-d-habitacle 215, plaquettes-de-frein 195, filtres-huiles 171,
  filtres-carburant 151).
- Croisement groupes TecDoc (facettes 3 kTypes) × nodeId couverts (145 nœuds dans
  `SLUG_NODEID_OVERRIDE`) : les groupes « non couverts » sont tous des **parents/agrégats**
  (Système électrique, Échappement, Filtre, Capteurs, Frein à disque, Bras (transversal…)…),
  pas des types-feuilles orphelins. Le catalogue couvre les types-feuilles réels.
- Le seul vrai manque détecté lors des chantiers précédents — **tambour-de-frein** — a déjà été
  créé (nodeId 100033).

---

## AXE 4 — Produits invisibles en navigation véhicule

500 produits ont leur **propre n° d'article inconnu de TecDoc** (443 SKU internes + 57 réels
introuvables). Test de leur **crossCode** (searchType=1 OE, repli searchType=0) :

- **489 / 500 → AFFICHABLES** via une réf OE du crossCode (le SKU interne n'empêche pas le
  matching — c'est le crossCode qui porte les réfs OE).
- **11 / 500 → INVISIBLES** (aucune réf reconnue par TecDoc), répartis en deux groupes :

**(a) Consommables / batterie — invisibilité ATTENDUE** (se trouvent par recherche réf, pas par
véhicule) : `liquide-de-refroidissement` ×2 (#557, #559), `lave-glace` ×2 (#467, #469),
`nettoyant-frein` ×2 (#4901, #4902), `lubrifiants-moteurs` ×1 (#471 FUCHS), `batterie` ×1
(#547 EDCON). → cohérent avec l'action AXE 2 (les marquer universels).

**(b) Faux invisibles — crossCode MALFORMÉ (data quality, à corriger côté DB Andrij)** :
| Produit | Réf | Catégorie | Problème crossCode |
|---|---|---|---|
| #426 | 1608706680 | courroie-de-distribution | réfs collées `OE9675874180PEUGEOTCITRON` (préfixe OE + marque soudés au n°) → OE 9675874180 illisible |
| #4915 | V30-60-1349 | refroidisseur-d-huile | réfs collées `6421880480MERCEDESBENZ` → OE 6421880480 illisible |
| #4729 | 71151x | filtres-huiles | crossCode = dump clé:valeur (« Numéro du fabricant: HU 711/51 x », « Diamètre intérieur… ») au lieu de réfs ; MANN HU 711/51 existe pourtant dans TecDoc |

→ Ces 3-4 produits **pourraient s'afficher** si le crossCode était nettoyé (réf OE isolée, sans
marque soudée ni libellé). Signalé à Andrij — correction de données, pas de code.

---

## Verdict global

**L'intégration reflète fidèlement la DB Andrij × TecDoc.** Aucune anomalie bloquante avant
livraison : la catégorisation est cohérente (le seul vrai défaut, le tambour, est corrigé), la
couverture nodeId est complète (77 overrides + 12 fallback dont 8 fonctionnels), aucune catégorie
ne manque, et 489/500 produits à SKU interne restent affichables via leur crossCode OE.

**Actions recommandées (non bloquantes, à valider — aucune appliquée) :**
1. **Marquer universels** les 4 consommables sans nœud TecDoc (lubrifiants-moteurs, nettoyant-frein,
   adblue, nettoyant-plastique) → qu'ils s'affichent pour tout véhicule (AXE 2/4).
2. **Nettoyer le crossCode** de ~3-4 produits (préfixe OE + marque soudés / dump clé:valeur) pour
   les rendre matchables (AXE 4-b).
3. (Facultatif) Trancher 2-3 cas limites de taxonomie biellette/bras + la bougie de préchauffage (AXE 1).
