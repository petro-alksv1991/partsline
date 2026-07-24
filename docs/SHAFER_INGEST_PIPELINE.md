# SHAFER INGEST — pipeline prêt-à-brancher (en attente du fichier fournisseur)

**Statut : scaffold opérationnel, données absentes.** Le fichier Shafer (applications + OE + EAN +
dimensions) a été demandé via Andrij (session 2026-07-23 ; la demande de dimensions découle du
constat T2 : 672/886 plaquettes proxy visibles sont Shafer **sans dimensions TecDoc** → fail-open).
Ce document décrit ce qui se passera le jour où le fichier arrive — objectif : être productif en
heures, pas en sprint.

## Pourquoi c'est le levier n°1 anti-FP restant

L'audit de parité (2026-07-21) classe la sur-largeur résiduelle :
- **S1b = 3 452 occurrences** : proxies Shafer/aftermarket SANS identité propre TecDoc — couverture
  par construction, IRRÉDUCTIBLE par algorithme (le pont jumeaux est la seule voie d'affichage).
- Les pires jumeaux errants (ex. DELPHI LX0439) n'ont **aucune dimension** dans TecDoc → le gate
  géométrique FN-safe ne peut pas les juger → denylist manuelle (SB23746 : 305 kTypes).

Le fichier fournisseur transforme ces inférences en **données** : applications → liens prouvés,
dimensions → T2 opérant sur Shafer, OE/EAN → upgrades d'identité.

## Étape 0 — ingestion (implémentée : `scripts/shafer_ingest.py`)

```bash
python3 scripts/shafer_ingest.py fichier_shafer.csv            # auto-détection des colonnes
python3 scripts/shafer_ingest.py fichier.xlsx --map ref="Réf"  # mapping manuel si besoin
python3 scripts/shafer_ingest.py --selftest                    # fixture embarquée (tourne en CI)
```

Sorties (`scripts/data/shafer_ingest/`) :
- `shafer_supplier_canonical.json` — format canonique stable :
  `{ refNorm: { ref, ean, oes[], dims{axle,disc,l,w,h}, applications[] } }`
  (refs et OE normalisées comme `normalizeRef` : majuscule + alphanumérique).
- `SHAFER_INGEST_REPORT.md` — couverture + croisement repo : refs déjà dans le pont
  (`shafer-cross.json`, 2 891 clés), refs du canal tolerant / noIdentity de
  `sku-legacy-index.json`, refs avec dims T2-exploitables (règle `usable` de `t2-gate.ts` :
  Ø disque OU ≥2 de l/w/h).

Tolérant au format : CSV `;`/`,`/tab auto-détecté, XLSX si openpyxl, en-têtes FR/EN/UK.

## Étapes aval (à câbler à réception — dans l'ordre de valeur)

1. **dims → T2 Shafer** : seed des critères par ref dans une source locale consultée par
   `fetchSkuBrakeCrit`/`getArticleCrit` (même format `BrakeCrit`). Effet : les plaquettes proxy
   fail-open deviennent jugeables → le gate T2 (v4_1) peut cacher les mismatches durs sans denylist.
2. **oes + ean → identité** : entrée additionnelle de `scripts/v4_build_index.py` au rebuild
   mensuel — de nouvelles résolutions own/tolerant sortent des SKU de `v3_fallback`.
3. **applications → liens prouvés** : résolution texte→kType via `getLinkageTargets` (batch,
   supervisé), production d'un CSV de paires (ref, kType, verdict fichier) : les S1b confirmés
   deviennent affichage justifié par DONNÉE fournisseur ; les S1b infirmés = candidats denylist
   soumis à Andrij (jamais appliqués automatiquement).

## Garde-fous (doctrine inchangée)

- **GARDE SENTINELLE (FE33826D)** : le pipeline ne modifie JAMAIS overrides/denylist/allowlist —
  il produit des artefacts ; tout apply passe par la revue humaine existante.
- Les 557 paires de la zone grise restent tranchées par Andrij ; une application fournisseur
  contradictoire avec un verdict Andrij est signalée, pas appliquée.
- Rebuild d'index : mécanisme mensuel existant (`v4_rebuild_index.sh`), inchangé.
