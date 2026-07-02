# CHECKPOINT Phase 0+1 — MATCHING_V2 (5 cas client, avant/après)

DB DigitalOcean + TecDoc live. Moteur : `lib/matching/engine.ts` (set P∪M + 4 tiers). `type:'P'` résout
les moteurs pour VP **et** LCV (Transit 101110, Mégane 117855) → **un seul chemin, pas d'inférence**.

## Les 4 contrôles imposés

| Contrôle | Résultat | Attendu | Verdict |
|---|---|---|---|
| **Apport set 'M'** (mExtra) | **113 articles** | ≥10 | ✅ le P∪M fonctionne |
| **Dégénérescence Tier 1** | LINKED=19 (≠0) ; cohérence marque 17 ok / 0 incohérent / 2 n/a | LINKED≠0 | ✅ pas d'effondrement vers l'OE ; Tier 1 clé sur n° d'article (pas mfrId) → robuste sans champ marque |
| **FN de troncature récupérés (LINKED)** | 4 | ~21 | ⚠ voir note |
| **Résidu FP (OE_MULTI)** | ~103 confirmés `linkage P=0` | 0 | 🔴 **le modèle spec ne corrige PAS les FP** |

Distribution tiers (somme 5 cas × catégories) : **LINKED=19, OE_MULTI=103, OE_SINGLE=16, NO_MATCH=2786.**
Affichés « compatible ferme » — avant (flux actuel) = **95** ; après (spec : LINKED+OE_MULTI) = **122** → le
modèle spec affiche **plus**, pas moins.

## 🔴 Constat bloquant : `OE_MULTI ≥2 → compatible` réintroduit les faux positifs

Tous les FP compresseur restent en OE_MULTI et sont donc affichés « compatible » :

| Cas | before | LINKED | OE_MULTI | OE_SINGLE |
|---|---|---|---|---|
| BV776KW compresseur | 19 | 0 | **19** | 0 |
| EM561AQ compresseur | 15 | 0 | **15** | 0 |
| DG503JB compresseur | 4 | 0 | **4** | 0 |
| DS914AA compresseur | 9 | 1 | **8** | 0 |

**Pourquoi** : le nœud compresseur du véhicule contient des articles aftermarket **multi-fit** (liés au
véhicule ET à des dizaines d'autres) dont les `oemNumbers` couvrent de nombreux véhicules → l'`oeIndex`
est pollué → n'importe quel compresseur d'une autre voiture partage ≥2 OE → OE_MULTI → affiché.

**Test co-article** (les ≥2 OE partagées viennent-elles d'un seul article lié ?) — **n'isole pas les FP** :
les compresseurs « FP » partagent jusqu'à **53 OE avec un seul article lié** (NRF 32214 : coArticleMax=53 ;
NISSENS 890632 : 41 ; NRF 32936 : 30). C'est le signe que ce sont très probablement des **équivalents OE**
que le linkage per-kType de TecDoc **n'enregistre pas** (décalage OE/kType confirmé par TecAlliance) —
pas de simples coïncidences. La frontière « compatible / FP » pour les matches OE est **intrinsèquement
ambiguë**, et le linkage par article au runtime est **interdit** (règle du brief).

> Note « FN récupérés = 4 » : la métrique ne compte que les passages en **LINKED**. Beaucoup d'ex-FN
> repassent en OE_MULTI (comptés ailleurs). Elle n'est pas un échec — elle confirme que le n° d'article
> propre du produit est rarement dans le set lié (19/2924), donc la **recouvrance passe surtout par l'OE**,
> ce qui ramène à la même décision ci-dessous.

## Décision requise avant Phase 2+ : sémantique de `OE_MULTI`

Le brief définit Tier 2 (OE_MULTI) = « compatible, affiché ». Les données montrent que **ça reproduit les
FP**. Conformément à la règle « le set filtré serveur EST la vérité », seul **Tier 1 (n° d'article ∈ set
lié P∪M)** est une vérité de compatibilité ; les tiers OE sont **heuristiques**. Trois options :

| Option | Compatible ferme | Uncertain (badge) | Masqué | FP fermes | Effet client |
|---|---|---|---|---|---|
| **A — spec littéral** | LINKED + OE_MULTI (122) | OE_SINGLE (16) | 2786 | **~103** | montre tout, FP persistants |
| **B — doctrine (recommandé)** | LINKED (19) | OE_MULTI + OE_SINGLE (119) | 2786 | **0** | 0 FP ferme ; équivalents visibles en « à vérifier » |
| **C — seuil co-article** | LINKED + (OE_MULTI co-article≥N) | reste OE | 2786 | à calibrer | intermédiaire, mais seuil fragile (cf. test co-article) |

**Recommandation : Option B.** Elle respecte la règle « set serveur = vérité », atteint **0 FP ferme**, et
répond aux deux plaintes du client : plus aucune pièce **affirmée** compatible à tort, et les équivalents OE
restent **visibles** sous badge « compatibilité à vérifier » (jamais masqués à tort → 0 VP perdu au sens
« disparu »). Le seul « coût » est que des équivalents OE ne sont plus **affirmés** fermes — ce qui est
correct puisque TecDoc ne les lie pas.

---

## DÉCISION (2026-07-03) : Option B appliquée + 3 corrections

Stats CORRIGÉES (set P∪M complet, `decideProduct` 3 niveaux) sur les 5 cas client :
**Compatible (LINKED) = 19 · probable (OE_MULTI) = 103 · incertaine (OE_SINGLE) = 16 · masqué = 2786.**
**FP au niveau « Compatible » = 0** (LINKED = article réellement lié P∪M). Apport set 'M' = **+113**.

1. Recalcul P∪M : le label `linked` du test co-article utilisait `type:'P'` seul (mauvais) ; la
   classification par tier, elle, utilise déjà `artNoIndex` P∪M → LINKED complet. Rien ne reste à tort en OE_MULTI.
2. Sémantique UI 3 niveaux visibles + masqué (`TIER_LABEL`), tri `compareDecisions` (LINKED → OE_MULTI par
   `sharedTotal` desc → OE_SINGLE ; CDS/PDS tie-breaker intra-tier côté route). `coArticleMax` collecté
   (ANDRIJ_REVIEW) pour une future promotion des « probables » très évidents — collecté, pas calibré.
3. `scripts/audit/ANDRIJ_REVIEW.md` généré (liste lisible par cas × catégorie, verdict pièce par pièce).

Critère Phase 4 (Test A) : **42/42 FP retirés du niveau « Compatible »** (réapparaître en probable/incertaine
est conforme).
