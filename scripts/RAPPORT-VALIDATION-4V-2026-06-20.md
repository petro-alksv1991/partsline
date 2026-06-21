# Rapport final — Validation 4 véhicules + Root Cause A/B
**Date :** 2026-06-20  
**Branche :** feature/tecdoc-integration  
**Véhicules :** DR-860-EY (C S205, kType=108006) · EL-443-MM (Sprinter 906, kType=119579) · DB-925-NC (E W212, kType=32161) · DT-825-LT (Sprinter 906, kType=30942)

---

## 1. Faux négatif de test — FEBI 100472

**Commit :** `27e4443`  
**Problème :** Le script de validation cherchait `s.p.sku === '100472'` mais le produit id=138 a `sku='SKU-1778279623272'` et `code='100472'`. Score réel = 2. Aucune régression produit.  
**Fix :** `s.p.code === '100472' || s.p.sku === '100472'` dans `scripts/validate-4-vehicles.ts`.  
**Phase 2 après fix :** 6/6 PASS (FEBI 100472 ✅, MANN WK820 ✅, FEBI 108288 ✅, BRECK 291920070300 ✅, NRF 32860 override ✅, composants-d-embrayage ✅).

---

## 2. Root Cause A — Fix resolveNodeIds (slug→nodeId mapping)

**Commits :** `15fad22` → `c4bdd29` → `f5f0161`  
**Fichier :** `app/api/category/products/route.ts`

### Cause racine
18 catégories avaient `nodeId=null` (score < 0.6) → TecDoc sans filtre catégorie → 1097–1730 articles (catalogue entier véhicule) → OEM set trop large → 0 produits matchés. Deux sous-causes :
- **A) Slug mangled :** accents érodés lors de la génération URL (`é`→rien, `à`→rien) → `dmarreur` au lieu de `démarreur`, `tanchit` au lieu de `étanchéité`
- **B) Vocabulaire divergent :** anglicisme (`intercooler`, `cardan`) ou terme différent de TecDoc FR (`culbuteur` → "Réglage de soupape")

### Solution — Layer 1 : SLUG_NODEID_OVERRIDE
Hardcode direct pour 3 catégories où aucun synonyme n'atteint 0.6 :

| Slug | nodeIds | Justification |
|---|---|---|
| `composants-lectriques-de-la-climatisation` | [100243] | Seul groupe AC disponible pour ce kType |
| `rservoir-de-liquide-de-direction-assiste` | [100199, 100012] | Pas de facette "réservoir direction" — proxy pompe+direction (30–40 articles, fetch complet ≤200) |
| `capteur-de-temprature-...` | [100553] | 100874 (Module refroidissement) était incorrect ; 100553 (Capteurs/Contact) contient "Sonde température liquide refroidissement" ×3 |

### Solution — Layer 2 : SLUG_SYNONYMS
15 phrases alternatives essayées uniquement quand score original < 0.6 :

| Slug | Synonyme | nodeId(s) attendu(s) | Score |
|---|---|---|---|
| `dmarreur` | `demarreur` | 100359, 100353 | 1.0 |
| `rservoirs-de-carburant-et-composants-associs` | `reservoir carburant piece` | 101760, 100216, 101763 | 0.60 |
| `joint-d-tanchit-vilebrequin` | `bague etancheite arbre radial` | 100521 | 0.80 |
| `joint-d-tanchit-arbre-cames` | `arbre came` | 100397 | 0.667 |
| `composants-de-recirculation-des-gaz-d-chappement` | `recyclage gaz echappement` | 100791, 100542 | 0.75 |
| `vase-d-expansion-liquide-de-refroidissement` | `vase expansion` | 100112 | 1.0 |
| `cardan` | `arbre transmission` | 100062, 100703 | 0.667 |
| `intercooler` | `refroidisseur air suralimentation` | 100393 | 0.75 |
| `culbuteur` | `soupape reglage` | 100424 | 1.0 |
| `joints-rotule-et-composants-associs` | `rotule suspension` | 100581 | 0.667 |
| `filtre-de-transmission-automatique` | `boite vitesse automatique` | 100240 | 0.667 |
| `bras-de-suspension-et-composants-associs` | `bras oscillant suspension` | 100208 | 0.667 |
| `kit-d-embrayage-et-volant-moteur` | `kit embrayage volant` | 100051 | 0.667 |
| `joint-de-cache-culbuteurs` | `joint couvre culasse` | 100227 | 0.75 |
| `kit-de-vidange-d-huile-pour-transmission-automatique` | `jeu pieces vidange` | 103475 | 0.667 |

### Résultats post-fix

**15/18 catégories résolues sur tous les véhicules.** Les ZERO_DISPLAY restants sur ces 15 catégories sont Root Cause B (OEM mismatch) — comportement correct du système.

**3 NODE_NULL résiduels (documentés inline, pas de fix maintenant) :**
- `intercooler` → kType=32161 (E-Class W212) — facette absente
- `rservoirs-de-carburant-...` → kType=32161 (E-Class W212) — facette absente
- `kit-d-embrayage-et-volant-moteur` → kType=32161 + 108006 (W212 + C-Class W205) — Mercedes ne publie pas de kit embrayage dans TecDoc pour ces modèles

### Performance post-fix
| Métrique | Avant | Après |
|---|---|---|
| Latence moyenne | 217ms | 156ms (−28%) |
| Latence P95 | 506ms | 453ms |
| Latence max | 890ms | 782ms |
| Appels > 2s | 0 | 0 |
| Facet calls | 4 (1/kType) | 4 (inchangé, cache ok) |

---

## 3. Root Cause B — Diagnostic OEM mismatch (pas de fix de code)

### Résumé
Les ZERO_DISPLAY restants après Root Cause A ne sont PAS des bugs de code. Le système de matching OEM fonctionne correctement : il filtre les produits dont les crossCodes ne correspondent pas aux OEM TecDoc du véhicule.

### composants-de-direction (30 produits, 0 affiché sur 4 véhicules)

**Diagnostic :** Les 30 produits (STELLOX, Delphi, etc.) ont exclusivement des références AUDI/VAG (formats 4F0, 8K0, 4G0, 4H0, 8J0, Daihatsu). TecDoc pour les 4 Mercedes testés retourne des refs A205xxxx, A906xxxx, A212xxxx. Aucun recouvrement possible.

**Conclusion :** Gap de catalogue. La catégorie contient des pièces de direction pour Audi A4/A6/A8/TT — aucun produit Mercedes. Le système filtre correctement. **Informer Andrij/équipe achat** pour éventuellement référencer des pièces de direction Mercedes dans cette catégorie si nécessaire.

### disques-de-frein (14 produits, 0 affiché sur C-Class et E-Class)

**Diagnostic :** Les produits Sprinter 906 (BREMBO 8950911 ref A9064230012, TEXTAR 92301003 ref A9104232100) s'affichent correctement pour EL-443-MM et DT-825-LT (Sprinter). Ils ne s'affichent pas pour DR-860-EY (C-Class) et DB-925-NC (E-Class) car leurs OEM refs (A000421xxx pour W205) sont différentes — comportement attendu. BREMBO 09C24010 a des refs Ford uniquement.

**Conclusion :** Pas de bug. Incompatibilité véhicule/génération correctement détectée. Aucune action.

### support-moteur (12 produits, 0 affiché sur 4 véhicules)

**Diagnostic :** Les 12 produits ont des refs Ford (FEBI 104407), Renault (UCEL 10829), VW/Skoda (FEBI 109366). TecDoc W205 retourne A2052407800/A2052407900 (supports W205). Zéro recouvrement.

**Conclusion :** Gap de catalogue. Aucun support moteur Mercedes en DB dans cette catégorie. **Informer Andrij/équipe achat.** Le zéro display sur 4 véhicules est correct.

---

## 4. Notes DB identifiées en cours de session

- **MEYLE id=96** (`code=0146310015`) — Pompe hydraulique déplacée de `rservoir-de-liquide-de-direction-assiste` (id=91) vers `composants-de-direction` (id=75). ✅ Exécuté le 2026-06-18 (`UPDATE "Product" SET "categoryId" = 75 WHERE id = 96`). Total composants-de-direction : 30 → 31 produits actifs.
- **Catégorie `shafer` (id=143)** — 61 produits SCB/SL/SOP en revue manuelle pendante (migration partielle `42a358d`).

---

## 5. Non-régressions confirmées (Phase 2 — inchangées)

| Test | Résultat |
|---|---|
| FEBI 100472 (EL-443-MM, filtres-carburant) | score=2 ✅ |
| MANN WK820 (EL-443-MM, filtres-carburant) | score=2 ✅ |
| FEBI 108288 (EL-443-MM, filtres-carburant) | score=0 (filtré, correct) ✅ |
| BRECK 291920070300 (DT-825-LT, plaquettes-de-frein) | score=1 ✅ |
| NRF 32860 (DT-825-LT, compresseur-clim) | override ✅ |
| composants-d-embrayage (DT-825-LT) | nodeId=[100050] ✅ |
| Faux positifs OM642 sur kType=30942 | 0 ✅ |
| Phase 3 filtres [1,4,1,4] / [2,7,2,7] / [4,9,2,10] / [6,6,6,6] | inchangés ✅ |
