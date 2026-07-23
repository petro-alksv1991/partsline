# PERF BASELINE — /api/search/results (preset v4_0) — 2026-07-23

Handler invoqué en direct (type=ktype, 8 véh × 2 : cold puis warm). Segments via Server-Timing.

| segment | cold p50 | cold p95 | warm p50 | warm p95 |
|---|--:|--:|--:|--:|
| vis_resolve | 0 | 1 | 0 | 0 |
| tecdoc_fetch | 206 | 803 | 126 | 223 |
| db_stock_override | 14441 | 19078 | 16552 | 24207 |
| linked_set | 185 | 206 | 2 | 4 |
| classify | 13251 | 16724 | 19 | 25 |
| total | 29447 | 35168 | 16921 | 24602 |

## Top-3 contributeurs (cold p50) : **db_stock_override** 14441ms · **classify** 13251ms · **tecdoc_fetch** 206ms

Cibles : warm p95 < 1000ms · cold first-hit p95 < 4000ms.
warm total p95 = 24602ms ⚠️ · cold total p95 = 35168ms ⚠️

## ⚠️ Caveat de mesure (CRITIQUE)
Mesuré depuis une machine LOCALE → DO (DB + TecDoc distants, sur Internet, TLS verify-full). En PROD l'app DO et
la DB sont CO-LOCALISÉES (~1ms/aller-retour) → les nombres ABSOLUS ci-dessus sont **fortement gonflés par la
latence réseau locale**, non représentatifs de la prod. Ce qui EST valide = la décomposition RELATIVE (qui
domine). Vrai baseline prod = lire le header Server-Timing / le log `PERF search/results` **depuis l'app DO**
(recommandé : activer le log 24h en prod et agréger).

## Lecture relative (valide malgré le caveat)
- **`db_stock_override` domine** : charge TOUS les produits en stock (~5281) AVEC `crossCode` (énorme, milliers
  de car./ligne) + jointure images, à CHAQUE requête → gros transfert (amplifié en local). `crossCode` n'est
  requis que par v3_fallback (~1,6%) ; v4_pair (98,4%) n'en a pas besoin → sur-fetch. (Retrait NON trivial :
  changerait le verdict v3 → hors P sans preuve.)
- **`classify` cold** : coût à froid = `resolveNodeIds`/facettes + fetchs v3_fallback par catégorie (le pré-warm
  couvre le linked_set v4_pair, PAS les facettes ni v3). Warm = 25ms (cache) → cache-fixable.
- **`linked_set` = 185ms cold** : cache persistant `TecdocLinkedSetCache` (DB) HIT → déjà optimisé.

## Candidats P2 (justifiés, verdict-diff-0 obligatoire)
1. **Index DB** (le plus sûr) : vérifier/ajouter index `Product(isActive, quantityStock, quantityStore)` et
   `ProductKtypeOverride(kTypeNumber)` (EXPLAIN dans le commit). N'altère JAMAIS les résultats.
2. **Pré-warm élargi** : étendre le pré-warm aux facettes + verdicts v3_fallback par kType → attaque `classify`
   cold. Verdict inchangé (mêmes appels, plus tôt).
3. **Sur-fetch `crossCode`** : fetch paresseux pour les seuls SKU v3_fallback (préserver le verdict v3, prouver
   diff-0). Gain transfert potentiellement le plus gros.
4. **Payload** : mesurer `catalogResults`/`stockResults` (KB) ; trimmer les champs non lus par le front.
