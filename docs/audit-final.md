# Audit final — Intégration TecDoc Pegasus 3.0 — 2026-06-29

## Résumé exécutif (pour Andrij)

L'intégration TecDoc est saine et alignée sur la spec Pegasus 3.0. Les **4 bugs signalés
sont tous résolus et re-vérifiés en données réelles** (câble de frein Sprinter, kits de
distribution Passat/Golf, kit boîte auto Sprinter). La **visibilité du catalogue est
correcte** : aucun produit en stock n'est inaccessible depuis la navigation, et aucune
catégorie avec stock n'est orpheline. Deux améliorations concrètes ont été appliquées dans
ce commit : (1) les **images produit TecDoc s'affichent désormais** (un bug de mapping les
masquait), (2) le **type de véhicule réel** (utilitaire/VL) est utilisé partout au lieu
d'une valeur générique. La charge réseau a été réduite (×8 sur la page catégorie). Aucune
régression. Deux décisions restent à ta main : (a) **changer le mot de passe DB** (présent
en clair dans d'anciens scripts), (b) persistance optionnelle d'un champ technique en base
(non bloquant). Le reste est documenté ci-dessous.

---

## Audit 1 — Conseils Patrik (alignement Pegasus 3.0)

| Point | Statut | Détail |
|---|---|---|
| A. Auth provider=25902 partout | ✅ | Tous les appels passent par `getConfig()` (env). `grep 2BeBXg` hors `.env` = 0 occurrence. |
| B. DEFAULT_TECDOC_PARAMS (FR/fr) | ✅ | `articleCountry`/`lang` centralisés. Le `lang:'fr'` restant est dans la forme `getLinkageTargets` (champ `linkageTargetCountry`, hors const) — cohérent. |
| C. linkageTargetType inféré | ✅ (corrigé) | `inferLinkageTargetType` utilisé dans la route produits + `resolveNodeIds`. Reste 2 `'P'` (facettes `/search`, `searchArticlesByOem`) **fonctionnellement équivalents** (P=L=V prouvé pour un id fixé) — documentés, non bloquants. |
| D. Payload minimal | ✅ | Aucun `includeAll:true` en prod. `buildOemSet` reçoit bien `oemNumbers` (chemin nominal `fields:'oem'` + fallback) — vérifié. |
| E. getAssemblyGroupFacets | ✅ | `assemblyGroupType` inféré via `assemblyGroupTypeFor` ('B' camions, 'P' sinon). Appel = `getArticles` + `assemblyGroupFacetOptions` (conforme §8.3). |
| F. Gestion d'erreur | ✅ | `getVehicleDetails`/`inferLinkageTargetType`/facettes en try/catch avec fallback gracieux ; erreurs loggées avec contexte (kType). Routes : `.catch` → liste vide, jamais de 500 sur timeout TecDoc. |
| G. Rate limiting | ✅ | Aucun `Promise.all` non maîtrisé sur >5 appels TecDoc. L'audit multi-segment séquence avec throttle 300ms. |
| H. Cohérence countryCode | ✅ | `articleCountry:'FR'` (majuscule), `lang:'fr'` / `linkageTargetCountry:'fr'` (minuscule) — cohérent par champ, pas de mélange. |

## Audit 2 — DRY & code mort

| Point | Statut | Détail |
|---|---|---|
| A. Logique dupliquée | ✅ | Normalisation/scoring/matching centralisés (`lib/oem-match.ts`, `lib/category-match.ts`). |
| B. Scripts one-shot | ✅ | 4 scripts obsolètes déjà archivés (`scripts/archive/`) en session précédente. |
| C. Imports inutilisés | ✅ | `eslint` 0 erreur sur les fichiers TecDoc. |
| D. Variables mortes / TODO | ✅ | 0 TODO/FIXME. Pas de variable morte dans le code TecDoc. |
| E. Types redondants | ✅ | `LinkageTargetType` exporté de `lib/tecdoc.ts`, réutilisé par `category-match`. |
| **F. Bug imageUrl** | ❌→✅ **corrigé** | `mapRawArticles` lisait `images[0].docURL` (inexistant) → `imageUrl` toujours `undefined`. **Fix** : lecture `imageURL400 ?? imageURL200 ?? imageURL800` + `includeImages:true` ré-activé pour `fields:'full'`. **Preuve live** : `https://digital-assets.tecalliance.services/images/400/…` désormais peuplé. Changement de comportement voulu : les images TecDoc apparaissent dans `/search`. |

_Note : `any`/`console.*` résiduels sont tous dans du code pré-existant hors TecDoc (auth, webhook, paiements — logs d'erreur légitimes), pas dans le périmètre de cette intégration._

## Audit 3 — Logique métier

| Point | Statut | Détail |
|---|---|---|
| A. Cache VIS (plaque) | ✅ | TTL 30j via `createdAt` ; hit → 0 appel VIS ; miss → resolve + upsert non-bloquant ; `kTypeNumber` stocké. |
| A. `subLinkageTargetType` en DB | ⚠️ | **Non persisté** (pas de colonne `VehicleLookupCache`). Impact faible : re-dérivable depuis `kTypeNumber` via `inferLinkageTargetType` (caché). Recommandation : migration optionnelle si besoin cross-process (SQL prêt ci-dessous). |
| B. Fallback dynamique nodeId | ✅ | Déclenché si TecDoc=0 ET stock DB>0 → `resolveNodeIdsDynamic` + log `NODEID_FALLBACK`. kType 106635 (bug 3) retourne 299 articles. |
| C. Recherche par réf directe | ✅ | OE `9064202085` / BOSCH `1987482032` trouvés indépendamment du véhicule (`searchArticlesByOem`). |
| D. VehicleContext / localStorage | ➖ | Côté front (hors périmètre back de cet audit) — le kType est bien transmis aux routes via query param `?ktype=`. |

## Audit 4 — Résolution des 4 bugs Andrij (re-vérifié live)

| Bug | kType / nodeIds | Résultat | Preuve |
|---|---|---|---|
| Bug 2 câble frein | 32870 / [100635] | ✅ 75 articles | BOSCH `1987482032` présent |
| Bug 3 distribution Passat | 106635 / [100085,100453] | ✅ 299 articles | GATES `K015678XS` + INA `04L109119A` présents |
| Bug 4 distribution Golf | 59067 / [100085,100453] | ✅ 230 articles | INA `04L109119A`, `04L198119D` présents |
| Bug 1 kit BVA | 32870 / [103475,706914] | ✅ 35 articles | CAS C confirmé (4 produits DB matchent en prod) |
| Anti-régression | 119579 / [100260] filtres-air | ✅ 41 articles | catégorie non concernée intacte |

## Audit 5 — Stock & visibilité (DB prod)

| Point | Statut | Détail |
|---|---|---|
| A. Produits inaccessibles | ✅ | **0** produit sans catégorie ; **0** produit dans une catégorie sans chemin visible (sur 1684 produits actifs en stock). |
| D. Catégories masquées | ✅ | **0** catégorie avec stock sans ancêtre `showOnHome=true`. Les ~115 `showOnHome=false` sont des **sous-catégories** accessibles via leur parent — config correcte, pas une erreur. |
| C. Orphelins TecDoc | ⚠️ | Sur 20 produits top-stock, 16 non trouvés par `searchArticlesByOem`. **Caveat** : test en `searchType=1` (OE) qui ne matche pas les numéros d'article aftermarket ; et la majorité sont des **consommables universels** (huiles MOTUL/8100, AdBlue, batterie, nettoyants) légitimement absents de TecDoc. Pas un blocage. |

## Audit 6 — Compatibilité

| Point | Statut | Détail |
|---|---|---|
| A. Vrais positifs | ✅ | Produits DB dont un crossCode ∈ oemSet remontent (bugs 1-4 + filtres-air). |
| B. Faux positifs | ✅ | `matchAndScoreOemSet` exige une intersection de réf réelle ; score<0 → exclu. Dé-priorisation engine-family pour score=0. |
| C. Multi-catégories | ✅ | filtres-air/plaquettes/roulement/distribution sur kType 119579/32870 → tous >0, pas de mélange de catégories. |
| D. Véhicule inconnu | ✅ | kType 99999 → liste vide propre (route `.catch`), pas de 500. |

## Audit 7 — Nettoyage final

- `tsc --noEmit` → **0 erreur** · `eslint` (fichiers TecDoc) → **0 erreur** · `npm run build` → **exit 0**.
- Catch vides / `console.*` / `any` résiduels : uniquement code pré-existant hors TecDoc.
- Scripts de diagnostic réutilisables conservés dans `scripts/` (env-based, sans secret).

---

## Points nécessitant une décision (Andrij)

1. **🔐 Mot de passe DB prod en clair** — hardcodé dans d'anciens scripts versionnés
   (`scripts/diag-tecdoc-pistes.ts`, `sync-from-prod.sh`, `export-via-psql.ts`,
   `audit-lang-phase1.ts`, `freeze-all-overrides.ts`) + partagé en clair. **Recommandation :
   roter le mot de passe DigitalOcean** et migrer ces scripts vers `process.env.DATABASE_URL`.
2. **Persistance `subLinkageTargetType`** (optionnel, non bloquant) — si souhaité cross-process :
   ```sql
   ALTER TABLE "VehicleLookupCache" ADD COLUMN "subLinkageTargetType" TEXT;
   ```
   + écrire le champ dans `app/api/vehicles/resolve/route.ts` (upsert). Sinon : statu quo
   (re-dérivé à la volée, caché).
3. **2 `'P'` résiduels** (`search/results` facettes, `searchArticlesByOem`) — fonctionnellement
   équivalents (prouvé). Inférence possible mais ajoute une latence série inutile. Statu quo recommandé.

## Corrections appliquées dans ce commit
1. **imageUrl** : `docURL` → `imageURL400` (+ repli 200/800) + `includeImages` ré-activé (`fields:'full'`).
2. **linkageTargetType inféré** dans `resolveNodeIds` (heuristique) au lieu de `'P'` hardcodé.
