# TRIAGE FP EN PRODUCTION — 2026-08-02 (diagnostic, aucune écriture)

Source : relevés d'Ivan sur la prod (préréglage `v4_1`), 10 recherches sur 4 véhicules réels
(Sprinter B906 kt119579, Classe E W212, Citroën DS5, Audi A4 B8). Méthode : incohérence
dimensionnelle à l'œil, comme Andrij. Analyse ci-dessous faite **hors ligne sur l'index embarqué**
(`lib/matching/sku-legacy-index.json`, `lib/matching/shafer-cross.json`, denylists de `docs/`) —
aucun accès prod/TecDoc requis, donc reproductible en CI.

## 1. DÉCOUVERTE PRINCIPALE — effondrement d'identité (classe NON documentée)

La famille SX1845 (filtres à air, Sprinter) n'est pas un cas de sur-largeur ordinaire :

| SKU | dims annoncées | legacyIds (identité primaire) |
|---|---|---|
| SX1845 | 352×265×58 (= consensus Knecht/Hengst/Mann/Febi) | 23 ids |
| SX1845NB | **305×146×87** | 31 ids |
| SX1845M | **305×146×87** | 31 ids — **identiques à SX1845NB** |
| SX1845MNB | **305×146×87** | 31 ids — **identiques à SX1845NB** |

Vérifié : `SX1845NB == SX1845M == SX1845MNB` (ensembles d'identité **égaux au bit près**) et
`SX1845 ⊂ SX1845NB` (8 ids d'écart). Des pièces physiquement différentes (presque deux fois moins
larges) sont donc **strictement indiscernables** pour le moteur : dès qu'un membre du groupe est lié
au véhicule, tous s'affichent.

**Racine — ce n'est PAS le constructeur d'index.** Il ne rogne pas les suffixes : c'est
`shafer-cross.json` (issu du .xls fournisseur) qui attribue aux 4 variantes des groupes d'équivalence
quasi identiques (76 à 79 réfs, très largement recouvrants, dont le même OE `A0000905001`). Le
builder résout fidèlement ces groupes ; la perte d'information est **en amont, dans la donnée
fournisseur**.

### Ampleur systémique (index complet)

| Mesure | Valeur |
|---|--:|
| SKU couverts par l'index | 4 707 |
| Groupes d'identité strictement identique | **467** |
| SKU indiscernables d'au moins un autre | **970 (20,6 %)** |

Motif dominant : familles Shafer à suffixes — `SX1583/M/NB/NS/NSNB` (5 SKU), `SX220/M/MNB/NB`,
`SX786…`, `SX9353…`, `SX792…`, `SX492…`, `SX4068…`, `SX3502…`, `SX2631…`, `SX827/LPG/LPGNB/NB`,
`SA165837600A/S/SAK…`. Les suffixes encodent des différences réelles (montage, génération, GPL,
charbon actif) que l'identité ne porte pas.

**Pourquoi ni v4_1 ni T2 ne peuvent l'attraper** : ces SKU ont `own = 0` (aucune identité de marque
en TecDoc) → `strictScoped` ne s'applique pas (il exige `own.length > 0`), et T2 est en fail-open
faute de dimensions TecDoc pour Shafer. C'est une classe distincte de S1/S1b, à traiter séparément.

## 2. Statut d'identité des cas signalés

| Réf | own | primary | Lecture |
|---|--:|--:|---|
| SB24008, SB29200, SB23746 | 0 | 41 / 62 / 53 | proxy jumeau seul (S1b) |
| FOE379D, SAK191S, FM4901D | 0 | 29 / 75 / 26 | proxy jumeau seul (S1b) |
| FEBI 108288, FEBI 29871 | 1 | 23 / 36 | identité propre TecDoc présente |
| KNECHT OX188D, OX388D, FEBI 22546 | 1 | 23 / 14 / 25 | identité propre TecDoc présente |
| KL248 | 0 | 0 | aucune identité → `v3_fallback` (canari documenté) |

**Conséquence de lecture** : les cinq réfs à `own = 1` sont, sous `v4_1`, soit liées **en propre** au
véhicule dans TecDoc (donc TecDoc les déclare compatibles — désaccord de données, pas sur-largeur de
notre côté), soit les relevés ont été pris avant la bascule. Seul l'endpoint explain tranche
(`proofClass` / `channel`). Les réfs à `own = 0` sont, elles, structurellement hors de portée des
gates actuels.

## 3. SB24008 sur kt119579 — trou de couverture confirmé

- `own = 0`, 41 legacyIds de jumeaux → affiché par pont, comme lors des incidents précédents.
- Dimensions annoncées **98,7×49 mm**, alors que le véhicule expose 136,7×63,2 (AR) et 163×67 (AV) :
  ce n'est **aucun** des deux essieux.
- **kt119579 n'est couvert par AUCUNE denylist.** `DENYLIST_SB24008_RECIDIVE_2026-07-15.csv` vise 9
  autres kTypes (15965, 19354, 19413, 30942, 32870, 34931, 101110, 107941, 131250) et n'a jamais été
  appliquée (dry-run en attente de GO).

Ce n'est donc **pas** une régression de la garde sentinelle : c'est une résurgence sur un véhicule
jamais couvert — le comportement attendu d'un correctif par paire (produit × véhicule) face à une
cause racine non traitée.

## 4. Levier disponible immédiatement (sans attendre le fichier fournisseur)

T2 est en fail-open sur Shafer parce que **TecDoc** n'a pas leurs dimensions. Mais les relevés
montrent que **nos propres fiches produit les portent déjà**, sous forme structurée :
`Longueur (A) - 305   Largeur (B) - 146   Hauteur (H) - 87`, y compris l'essieu pour les plaquettes
(`Côté de montage - Avant`). Cette donnée vit dans le champ `description` de `Product` (~2 269 SKU
Shafer en stock).

Un extracteur local alimentant le gate T2 avec ces dimensions rendrait jugeables les proxies
aujourd'hui en fail-open — et discriminerait les membres d'un groupe d'identité effondré, puisque
c'est précisément la dimension qui les sépare. C'est le seul levier qui attaque la classe §1 sans
dépendre du fichier Shafer.

## 5. Suite proposée (aucune action prise ici)

1. Confirmer §2 par explain sur les 5 réfs à `own = 1` (distinguer désaccord TecDoc / relevé pré-flip).
2. Prototyper l'extracteur de dimensions depuis `description` → mesurer en shadow le nombre de
   proxies que T2 pourrait alors juger, et le nombre de FP retirés, avant tout apply.
3. Traiter l'effondrement d'identité à la source : ne fusionner les identités de deux SKU que si
   leurs dimensions locales concordent (garde de désambiguïsation au build de l'index).
4. SB24008/kt119579 et les autres cas §2 à `own = 0` : denylist ponctuelle possible, mais c'est un
   pansement — les 970 SKU de §1 ne se traitent pas par paires.

Aucun code, flag, denylist ou override n'a été modifié par ce diagnostic.
