# Gate anti-faux-positifs UNIVERSEL — durabilité sans flag manuel

> 2026-07-01 · DB prod · TecDoc 25902. Objectif : protéger TOUT produit (présent et futur) du
> pattern faux positif multi-fit, sans dépendre d'un `ProductRiskFlag` pré-identifié ni d'audit QA
> périodique. Scripts : `gate-perf-measure.ts`, `gate-fn-scan.ts`, `gate-universel-validate.ts`,
> `build-category-generic-articles.ts`.

## Ce qui change
Le gate `LINKAGE_PROOF_GATE` (route.ts) ne consulte **plus** `ProductRiskFlag`. Il s'applique à
**tout produit** remplissant le pattern à risque : `score=1`, matché via **≤2 réfs OE partagées
SEULEMENT** (jamais son propre n° d'article). Décision par produit candidat :
1. **Garde `sharePartType`** (anti-faux-négatif) : si le TYPE du produit == type des articles
   sources (ex. « Jeu de plaquettes » vs « Kit de plaquettes de frein ») → **affiché** (légitime,
   juste non lié à CE véhicule). On ne masque QUE si le type **diffère**.
2. Si type différent → linkage live `searchType=0` : `here=0` **et** `global>0` (article connu de
   TecDoc mais non lié à ce véhicule) → **masqué** (faux positif). `global=0` (SKU interne inconnu)
   → **affiché** (sûreté FN). `here=-1` (erreur réseau) → on n'agit pas.
Accélérateur : **cache mémoire 24 h** par `(productId,kType)` et par `(productId,0)`=global
(`lib/linkage-cache.ts`) → amortit les appels répétés. `ProductRiskFlag` conservé pour la
**traçabilité/audit** mais n'est **plus une condition d'activation**.

## Mesure de performance (avant / après) — `gate-perf-measure.ts`
880 requêtes (catégories testables × 10 kTypes déjà validés) :

| | Total candidats | max/requête | p90 | p99 | requêtes >50 |
|---|---|---|---|---|---|
| **AVANT** (∩ ProductRiskFlag, 19) | 23 | 3 | 0 | 1 | 0 |
| **APRÈS** (universel) | 160 | **6** | 0 | 4 | **0** |

- Le volume **n'explose pas** (max 6 candidats/requête ; 82/880 requêtes ont ≥1 candidat, 91 % en ont 0 → coût nul).
- Latence d'UN appel `countArticleVehicleLinkage` : **p50 303 ms · p90 335 ms · p99 370 ms**.
- Appels en **parallèle** (`Promise.all`) → latence ajoutée/requête ≈ 1 aller-retour (~335 ms) même
  avec 6 candidats ; +1 fetch `generic` (sans images) quand des candidats existent. **≪ seuil 1 s p90.**
- Le **cache 24 h** ramène les vues répétées (même véhicule/catégorie) à ~0 appel. → **cache court
  adopté comme accélérateur**, pas de table statique.

## Découverte critique — la généralisation naïve créerait des FAUX NÉGATIFS
`gate-fn-scan.ts` (panel, classification via données `full`) : le gate naïf (`here=0 & global>0`,
sans garde de type) masquerait **78 produits distincts**, dont **59 LÉGITIMES de même type** —
plaquettes BREMBO/TEXTAR/TRW, compresseurs NISSENS/NRF, filtres MANN, rotules TRW… — qui matchent
par un OE partagé sur un véhicule où ils ne sont pas liés. **→ 59 faux négatifs inacceptables.**

**Discriminant** : les 19 vrais FP sont tous de **type DIFFÉRENT** de leur catégorie
(`sharePartType` = faux : STELLOX « steering rack boot » vs node direction ; « stabilisateur » ≠
« stabilisatrice »…) ; les 59 légitimes sont de **type identique** (`sharePartType` = vrai).
→ La garde `sharePartType` sépare proprement : masquer uniquement le type différent = **0 légitime masqué**.

## PARTIE 2 — genericArticleId : **REJETÉ par les données**
Reference file `lib/category-generic-articles.json` construit (93 catégories → genericArticleId
attendus). Mais le scan montre que le genericArticleId de l'article source est **« typique » de la
catégorie même pour de vrais FP** (ex. #45 STELLOX → source « Jeu de joints-soufflets, direction »,
un type direction typique). Le signal **ne discrimine PAS** FP vs légitime (dans les deux sens).
→ **Non câblé au gate** (l'utiliser masquerait de vrais FP ou n'en attraperait aucun). Le fichier
de référence est conservé comme artefact d'investigation. Seul `sharePartType` (texte) est retenu,
**en complément** du linkage (jamais en remplacement) — conforme à l'esprit de PARTIE 2.

## Validation — `gate-universel-validate.ts` (prod, SANS ProductRiskFlag)
- **A) 47/47** occurrences avérées **masquées** par le pattern seul (aucune lecture de flag). ✓
- **B) 0 faux négatif** :
  - SKU internes (global=0) → non masqués ✓ ;
  - légitimes **même type** (BREMBO P68063, TEXTAR, TRW GDB1658/JBJ113, NISSENS 890044) →
    `show(type identique)` / `not-candidate` → **jamais masqués** ✓ (protection sharePartType).
- **C) Produit FICTIF jamais flaggé** (id 999999, réfs d'un polluant réel) / kType 55337 →
  **masqué** (`here=0, global=1`) par le pattern seul = **preuve de durabilité** ; fictif à SKU
  inconnu (#999998) → affiché (sûreté FN). ✓

`tsc --noEmit` : **0 erreur** · `npm run build` : **exit 0** · `test-nodeids-regression` : **TOUS VERTS (11/11)**.

## Décision finale
- **Gate universel adopté** : plus de dépendance à `ProductRiskFlag` ; protège tout produit
  présent/futur ; garde `sharePartType` (0 faux négatif) ; cache 24 h.
- **Performance acceptable** (max 6 candidats/requête, ~335 ms p90 en parallèle, 0 requête >50) →
  pas besoin de table de cache persistante ; le cache mémoire 24 h suffit.
- `genericArticleId` **rejeté par les données** (non discriminant) — documenté, non câblé.
- `ProductRiskFlag` conservé pour audit (les 19 restent tracés) mais n'active plus le gate → Andrij
  peut ajouter n'importe quel produit sans jamais re-voir ce type de faux positif, sans audit périodique.
