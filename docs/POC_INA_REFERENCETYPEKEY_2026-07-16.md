# POC-INA — `referenceTypeKey='1'` comme preuve complémentaire (jamais gate seul) — 2026-07-16

**READ-ONLY, aucun override, aucun changement de verdict prod.** Outil : `scripts/v4_poc_ina_refkey.py`
(croise `v4_shafer_resolve.resolve_pair` avec `referenceTypeKey` mesuré searchType=0/did=204). 103 paires grises INA,
36 réfs, 568 appels TecDoc.

## Contexte
Volet A avait mesuré `referenceTypeKey='1'` à 79,5 % **sur 5 réfs INA échantillonnées** ; sur les **36 réfs** réelles
la couverture pondérée par OE = **17 %** (varie 0→95 % par réf) → signal **spécifique**, pas omniprésent. INA = plus
gros contributeur gris (103 paires) + couverture ≥50 % → seul candidat retenu pour un POC ciblé.

## Résultat chiffré
Verdicts pipeline (overlap-OE) sur les 103 paires INA :
| Verdict | Nb |
|---|--:|
| **EXCLU_SENTINELLE** (déjà FP humain/denylist) | **57** |
| CONFIRMÉ_COMPATIBLE (long_overlap) | 14 |
| TOUJOURS_INDÉCIDABLE | 25 |
| CONFIRMÉ_FP | 7 |

> Note : **57/103 paires INA sont DÉJÀ des FP connus** (sentinelles/denylist) → la zone grise INA « ouverte » est en
> réalité ~46 paires (14 compat + 25 indécidable + 7 FP).

### (1) Convergence / double preuve — sur les COMPATIBLE
**4/14** CONFIRMÉ_COMPATIBLE ont AUSSI ≥1 réf d'overlap marquée `referenceTypeKey='1'` (`529024710`·kt105905,
`422001810`·kt19518, `559 1808 41`·kt10929, `535016810`·kt32868). Tous sem==MATCH + long_overlap → le refkey
**converge** et pourrait étiqueter FORT. Les 10 autres compatibles n'ont pas de refkey sur l'overlap.

### (2) Bascule INDÉCIDABLE → COMPATIBLE — **0 bascule**
Sur 25 indécidables :
- **0** basculent avec le critère sûr (`referenceTypeKey='1'` sur overlap **+ sem==MATCH**, jamais refkey seul).
- **5** ont `referenceTypeKey='1'` sur overlap MAIS **sem==MISMATCH** → **garde active, NON basculés**. (Ce sont les
  5 kTypes de la réf `420023410` : overlap OE long + refkey='1' mais **marque véhicule hors marques OE de la pièce**
  = motif FE33826D. Un critère « overlap existe » les aurait fait basculer à tort.)
- **19** ont sem==MATCH mais **0 refkey sur overlap** (souvent 0 overlap tout court) → refkey n'a **rien à ajouter**.

### (3) Cross-check sentinelle (garde FE33826D) — **PASS**
**0** paire FP/sentinelle n'a `referenceTypeKey='1'` sur son overlap → le refkey ne « soutient » directement aucun FP
connu. **Mais** les 5 cas `420023410` (indécidables sem==MISMATCH) prouvent que refkey + overlap peut pointer un
**mauvais fit** → la garde (sem==MATCH obligatoire, refkey jamais seul) est **indispensable**.

## Verdict POC
- **Réduction de zone grise INA = 0** (0 bascule propre). Le critère `referenceTypeKey='1' + sem==MATCH` ne récupère
  **aucune** paire indécidable : les indécidables sem==MATCH n'ont pas de réf d'overlap marquée échangeable, et les
  seules paires refkey+overlap sont des conflits de marque (correctement bloqués).
- **Renfort de confiance = marginal** (4/14 compatibles → double preuve).
- **Risque = nul** (cross-check PASS), **mais la garde est validée comme obligatoire** par les 5 cas conflit.

## Décision — NE PAS intégrer comme critère de bascule
Le gate du GO (« si des cas réels basculent proprement ») **n'est pas atteint** (0 bascule). Intégrer
`referenceTypeKey` ne changerait **aucun verdict** (0 gris récupéré) et n'ajouterait qu'une étiquette FORT sur 4 paires,
au prix d'un fetch searchType=0 par pièce + un gate par-marque (≥50 % : INA/TRW/DELPHI/LEMFÖRDER/FAG) + doctrine.
**Rapport coût/valeur défavorable → non intégré.** Aucun changement pipeline/prod.

## CLÔTURE DÉFINITIVE — levier écarté sur TOUT le périmètre (pas seulement INA)

Le 0-bascule sur INA **n'est pas un artefact de marque** : il découle d'un **mécanisme structurel général**, donc
inutile de tester TRW/DELPHI/LEMFÖRDER/FAG (mêmes limites certaines).

> **`referenceTypeKey` répond à l'interchangeabilité pièce↔pièce, JAMAIS au fitment pièce↔véhicule.**

Conséquence, valable pour **toute marque** :
- **Là où l'overlap OE tranche déjà** (sem==MATCH + long_overlap) → la paire est **déjà** CONFIRMÉ_COMPATIBLE ;
  `referenceTypeKey` ne fait que **converger** (au mieux une étiquette FORT), **il n'ajoute aucune paire**.
- **Là où l'overlap ne tranche pas** (sem==MISMATCH, conflit de marque type `420023410`/FE33826D) → la garde
  **bloque à raison**, et `referenceTypeKey` (même à 100 %) **ne doit pas** débloquer (ce serait un FP de fitment).
- **Là où il n'y a pas d'overlap** → pas de réf partagée à marquer « échangeable » → **rien à ajouter**.

INA était le **meilleur candidat** (plus gros contributeur gris, couverture ≥50 %). Le résultat (0 bascule, 0 risque)
est donc un **plafond**, pas un plancher : aucune autre marque ne fera mieux, car la limite est **de nature** (le champ
mesure la mauvaise chose pour cet usage), pas de couverture.

**⇒ `referenceTypeKey` est ÉVALUÉ ET ÉCARTÉ comme critère de bascule sur l'ensemble du périmètre.** Chantier **clos**.

## Doctrine (à conserver)
`referenceTypeKey='1'` = **jamais** déclencheur de compatibilité, **jamais** seul, **jamais** sans sem==MATCH
corroborant. Même statut que **NO_DATA≠MATCH** et la **garde sentinelle** : un signal statistique ne prime jamais sur
(a) un verdict humain/sentinelle incompatible, (b) l'absence de preuve sémantique positive de fitment. **Réévaluable
UNIQUEMENT si un NOUVEAU mécanisme d'usage apparaît** (p. ex. un champ TecDoc de fitment véhicule, ou une combinaison
inédite) — **jamais** sur la seule base d'une nouvelle marque à tester.
