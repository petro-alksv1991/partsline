# Audit — Panel élargi (véhicules jamais audités)

**Date :** 2026-07-02 · **Base :** prod (DigitalOcean `defaultdb`) · **Lecture seule sauf overrides éventuels.**
**Provider TecDoc :** 25902 · **Throttle :** 300–320 ms séquencé.
**Scripts :** `scripts/audit-select-panel.ts` (ÉTAPE 1), `scripts/audit-slash-scan.ts` + `scripts/audit-slash-validate.ts` (ÉTAPE 2), `scripts/full-qa-validation.ts QA_BATCH=3` (ÉTAPES 3-4).
**Preuves brutes :** `docs/.tecdoc-raw-responses.json` (sections `etape2_slash_validate`), `docs/.panel-batch3.json`, `docs/.slash-validate.json`, `docs/full-qa-report-batch3.md`.

---

## ÉTAPE 1 — Sélection du panel élargi

**Méthode :** `VehicleLookupCache` prod agrégé par kType, trié par `SUM(lookups)` (consultations réelles),
en excluant les **33 kTypes déjà testés** en QA batch 1 (20) + batch 2 (14, `docs/full-qa-report-batch2.md`)
ainsi que `26848` (Audi A4 B8, déjà audité de bout en bout dans l'audit compresseurs + sku/troncature).
Cache prod : 98 kTypes distincts, dont **69 jamais audités**. Priorité à la **diversité de segments**
(marques neuves, SUV/premium, LCV, monospaces).

**Panel retenu : 20 kTypes** (aucun ne fait partie des 33 déjà testés) :

| kType | Véhicule | Segment neuf | driveType |
|---|---|---|---|
| 10878 | Citroën DS5 | — | Traction |
| 106279 | **Volvo** V40 (525) | marque jamais auditée | Traction |
| 106266 | **Opel** Vivaro B (X82) | marque jamais auditée / LCV | Traction |
| 145525 | Renault Trafic III (FG_) | LCV | Traction |
| 31567 | Toyota Verso (_R2_) | monospace asiatique | Traction |
| 31136 | Toyota RAV 4 III (_A3_) | **AWD** | Traction intégrale |
| 31011 | **BMW X3 (E83)** | SUV premium / **AWD** | Traction intégrale |
| 19634 | VW Touran (1T1) | monospace | Traction |
| 16658 | Mercedes CLK (C209) | coupé **RWD** | Propulsion |
| 13163 | Mercedes Classe M (W163) | SUV **AWD** | Traction intégrale |
| 133255 | Citroën Berlingo (K9) | LCV/monospace | Traction |
| 10929 | VW Tiguan (5N_) | SUV | Traction |
| 5853 | Renault Scénic III (JZ0/1_) | monospace | Traction |
| 45231 | **Lexus** RX (_U3_) | marque jamais auditée / SUV premium | Traction |
| 129833 | Toyota RAV 4 IV (_A4_) | SUV hybride asiatique | Traction |
| 131250 | Mercedes Sprinter (B907/B910) | LCV récent **RWD** | Propulsion |
| 19053 | Renault Clio III (variante moteur) | citadine | Traction |
| 18691 | Opel Zafira B (A05) | monospace | Traction |
| 14983 | Mercedes Sprinter 4-t (B904) | LCV lourd **RWD** | Propulsion |
| 57393 | Renault Scénic III (variante moteur) | monospace | Traction |

**Apports vs batch 1+2 :** 4 marques jamais auditées (Volvo, Opel, Lexus + Toyota au-delà du Yaris),
SUV premium (X3, Q5-pool, XC60-pool, RX, RAV4), **AWD réellement nouveau** (RAV4 III, BMW X3, Classe M —
le batch 2 n'avait trouvé aucun AWD neuf dans le cache), RWD (CLK, Sprinter B907/B904), monospaces
(Touran, Zafira, Scénic, Berlingo). Panel enregistré dans `docs/.panel-batch3.json` (référence pour
les futurs audits — repartir de cet échantillon élargi, cf. livrable).

---

## ÉTAPE 2 — Scan concaténation « / » dans le crossCode

**Méthode :** sur les 4939 produits actifs à crossCode non nul, on isole chaque token (split `[,;\r\n]`
comme `getRefs`) contenant `/`, on classe chaque `/` (date / taille / suffixe-de-variante / deux-réfs),
puis on **valide empiriquement par TecDoc** (`searchType=0 exact`) laquelle des deux interprétations
(concaténée vs splittée) correspond à un vrai n° d'article. Scripts : `audit-slash-scan.ts` → `audit-slash-validate.ts`.

**Volumétrie :**

| Mesure | Valeur |
|---|---|
| Produits actifs avec `/` dans un token crossCode | 2291 (**46,4 %**) — dominés par des **suffixes de variante** corrects (`WK 820/16` → `WK82016`, que TecDoc renvoie concaténé) |
| Occurrences `concat-suffix` (une seule réf, `/` interne) | 5043 |
| Occurrences `date` (`12/2019`) | 60 |
| Candidats « deux-réfs » loose (les 2 côtés alphanumériques) | 91 produits (1,84 %) |
| **Candidats « deux-réfs » stricts** (2 côtés ≥5 car., ≥4 chiffres, sans suffixe promo/kit/pcs) | **27 produits = 0,55 %** |

**Validation linkage des 54 paires strictes uniques :** `concat réel = 0` · `deux réfs réelles = 46`
· `partiel = 2` · `aucune réelle = 6`. Autrement dit, pour ces motifs à deux côtés « chiffrés »,
la **concaténation ne matche jamais** un article réel (`concat=0` sur 54/54) et le **split récupère
2 réfs réelles** dans 46 cas (ex. `26834/31858`, `80000707/80004334`, `21381086.Z/827642` — deux
articles TecDoc distincts existants).

**Décision : NE PAS modifier `getRefs` dans cet audit.** Le taux **réel** de motifs où le comportement
actuel est erroné (deux vraies réfs perdues par concaténation) est de **0,55 %, sous le seuil de 1 %**.
Le 46,4 % « avec slash » est massivement constitué de suffixes que la concaténation traite **correctement**
(comportement voulu, documenté dans `lib/oem-match.ts:1-5`). Modifier le pipeline de matching pour 0,55 %
introduirait un risque de régression disproportionné.

**Correctif sûr, prêt si le volume franchit 1 % (ou sur demande d'Andrij) :** rendre `getRefs` **additif** —
pour un token contenant `/`, émettre **à la fois** la forme concaténée (existante) **et** les segments
`/` qui passent le filtre strict (`≥5 car. alphanum., ≥4 chiffres, hors suffixes`). C'est « tenter les
deux interprétations » : additif (n'enlève jamais un match existant), borné (fragments courts/suffixes
exclus → pas de collision `16`/`2PROMO`), et couvert en aval par le gate linkage universel. Preuve à
l'appui : les 46 paires validées dans `docs/.slash-validate.json` + captures brutes
`docs/.tecdoc-raw-responses.json → etape2_slash_validate`.

---

## ÉTAPE 3 — Auto-découverte de sous-composants polluants hors blocklist

**Méthode :** on récupère le `genericArticleDescription` de l'article-source de **chaque** faux positif
confirmé du balayage (ÉTAPE 4), puis on regarde si un **type** de sous-composant récurrent, multi-marques,
**hors** blocklist, cause des matchs cross-catégorie. Extension uniquement sur **preuve** (comme
« valve de réglage » précédemment) — jamais par supposition (règle).

**Sources des 50 FP bruts, réparties en 2 mécanismes :**

| Source (`genericArticleDescription`) | Terme blocklist ? | # FP | Neutralisé en prod par |
|---|---|---|---|
| Jeu de joints-soufflets / Joint-soufflet, direction | **`joint`** ✓ | 9 | blocklist (OE exclue de l'oemSet) |
| Kit de réparation, coupelle de suspension | **`kit de reparation`** ✓ | 2 | blocklist |
| Kit de joints, injecteur | **`joint`** ✓ | 1 | blocklist |
| Kit de réparation, module de tube d'aspiration | **`kit de reparation`** ✓ | 1 | blocklist |
| Entretoise/tige, stabilisateur · Suspension, stabilisateur | non | 26 | gate linkage |
| Suspension / Bras de liaison, suspension de roue | non | 5 | gate linkage |
| Rotule de barre de connexion · Rotule de suspension | non | 3 | gate linkage |
| Huile moteur | non | 4 | gate linkage |
| Poussoir de soupape · Induit, démarreur | non | 2 | gate linkage |

**Décision : AUCUNE extension de blocklist justifiée.** Deux raisons empiriques :

1. **Les types « hors blocklist » sont le type PROPRE de la catégorie polluée**, pas des sous-composants
   universels cross-catégorie. « Entretoise/tige, stabilisateur » EST une biellette de barre stabilisatrice ;
   « Rotule de suspension » EST une rotule ; « Huile moteur » EST de l'huile. Les blocklister supprimerait
   les oemNumbers de **produits légitimes** de ces mêmes catégories → **faux négatifs**. La blocklist est
   réservée aux sous-composants **universels d'un AUTRE type** (coussinet/joint/valve dans un nœud
   compresseur) — c'est exactement le cas des 13 FP ci-dessus (`joint`, `kit de réparation`), **déjà couverts**.

2. **Le seul candidat cross-type isolé** (`Induit, démarreur` — un induit pollue un démarreur, produit #58
   sur le seul kType 5853) est **isolé** (1 occurrence) et **déjà neutralisé par le gate linkage** (preuve :
   `here=0`, `global=1`). Règle : override ciblé si isolé, blocklist si généralisable avec preuve → ici ni
   l'un ni l'autre n'est nécessaire (le gate universel suffit). Si ce type réapparaissait sur de nombreux
   véhicules/catégories avec un fort volume d'oemNumbers, on réévaluerait — ce n'est pas le cas.

> **ÉTAPE 3 : 0 nouveau candidat blocklist prouvé.** La blocklist actuelle couvre déjà tous les
> sous-composants cross-type rencontrés ; le reste relève du gate linkage universel.

---

## ÉTAPE 4 — Validation complète du panel élargi × 91 catégories

**Balayage** (`QA_BATCH=3`, 20 kTypes × 91 catégories, tiering complet) : **1960 combinaisons, 945 s**,
throttle 300 ms séquencé. Pipeline reproduit route.ts (ÉTAPE C/D/E), confirmation FP par **preuve linkage**
`searchType=0` (jamais heuristique). Rapport détaillé : `docs/full-qa-report-batch3.md`.

| Résultat | Valeur |
|---|---|
| Combinaisons testées | 1960 (395 avec résultats, 1565 vides) |
| Suspects FP bruts (oemNumber-only, **avant** gate) | 881 |
| → réfutés | 537 (≥3 réfs OE = vraie compatibilité) + 289 (même type) + 1 (article lié) |
| → **FP bruts confirmés** (linkage : article connu TecDoc mais lié kType=0) | **50** (48 fiables nodeId + 2 fetch global) |
| **Faux négatifs** (réf ∈ oemSet non retenue) | **0** |
| **Bugs 0-résultat** (stock matché mais 0 affiché) | **0** |
| Gaps catalogue légitimes | attendus (segments hors stock) |

**Vérification production « tous fixes actifs »** (`scripts/audit-e4-prodverify.ts`, reproduit
`buildOemSet{excludeSubcomponentOems}` + gate linkage + overrides) sur les **50 FP bruts** :

```
🔴 SHOWN en prod (vrais FP à corriger) : 0
✓  HANDLED (non montré en prod)        : 50   → blocklist 13 | gate linkage 37 | override 0
```

Les 50 FP détectés par la QA (qui teste **sans** blocklist) sont **tous neutralisés en production** :
13 par la blocklist sous-composants, 37 par le gate linkage universel — **0 affiché, 0 override
nécessaire**. Preuve brute par cas : `docs/.tecdoc-raw-responses.json → etape4_prodverify` +
`docs/.e4-prodverify.json`. Exemple (biellette STELLOX #4717 sur Renault Trafic 145525) :
`here=linkage(19397, 145525)=0` + `global=8` + type≠catégorie → **gate MASQUE**.

**0 faux négatif** : (a) la QA (ÉTAPE D, oemSet non filtré) relève 0 réf perdue ; (b) le gate ne masque
QUE des produits `type≠catégorie` + `linkage=0` + `global>0` (jamais un produit lié) ; (c) la blocklist est
doublée d'une **rescousse** (`countArticleVehicleLinkage>0` → réintégration) — aucun produit légitime retiré.

**Non-régression** : les **47/47** overrides `QA 2026-06-30` re-vérifiés par linkage restent corrects
(article toujours NON lié au véhicule après élargissement d'accès marques). 0 à revoir.

> **ÉTAPE 4 : 0 faux positif affiché, 0 faux négatif, 0 bug, 0 nouvel override.** Les fixes existants
> (blocklist + gate linkage universel) **généralisent parfaitement** à 20 véhicules jamais audités
> (marques neuves Volvo/Opel/Lexus, SUV premium/AWD, LCV, RWD, monospaces).

---

## Verdict global

**0 anomalie détectée nécessitant une correction.** L'audit du soupçon général d'Andrij, mené sur un
panel **auto-sélectionné de 20 véhicules jamais audités** (× 91 catégories = 1960 combinaisons), confirme
que le pipeline de matching est **robuste hors échantillon connu** :

- **Troncature** : aucune (rappel de l'audit précédent — comparaison par égalité exacte, cf. `docs/audit-sku-troncature.md`).
- **Concaténation « / »** : motif « deux vraies réfs » = **0,55 % < seuil 1 %** → pas de modification ;
  correctif additif sûr documenté et prêt si le volume franchit 1 %.
- **Sous-composants polluants** : **0 nouveau candidat blocklist** prouvé (les types non couverts sont
  soit le type propre de la catégorie — non blocklistables —, soit déjà pris par le gate linkage).
- **Panel élargi** : **50 FP bruts → 0 affiché en prod** (13 blocklist + 37 gate), **0 FN, 0 bug,
  0 nouvel override**. Non-régression 47/47 OK.

**Aucune correction de code appliquée** (aucune preuve n'en justifie). Livrables tooling : mode
`QA_BATCH=3` ajouté à `full-qa-validation.ts` + scripts d'audit + panel de référence
`docs/.panel-batch3.json` (point de départ élargi pour les futurs audits). `tsc --noEmit` : 0 erreur ;
`unit-oem-match` : 49/49 ; `test-nodeids-regression` : tous verts.
