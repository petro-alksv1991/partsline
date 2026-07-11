#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Génère (1) l'index runtime committé lib/matching/sku-legacy-index.json depuis le builder,
(2) le rapport fusionné « SKU sans identité TecDoc » (171 mécaniques ∪ 19 zéro-cross)."""
import hashlib, json, re
from collections import Counter, defaultdict
from pathlib import Path

ART = Path("docs/cross-artifacts")
idx = json.loads((ART / "sku_legacy_index.json").read_text())
zero_cross = json.loads((ART / "zero_skus.json").read_text())
brands = json.loads((ART / "brands_to_map.json").read_text())
OUT_OF_LIC = {b["brand_canon"] for b in brands if b.get("taxonomy") == "OUT_OF_LICENSE"}

norm = lambda s: re.sub(r"[^A-Z0-9]", "", str(s).upper())
CHEM = re.compile(r"nettoyant|liquide|lubrifiant|^huile|graisse|cire|cleaner|additi|dsodorisant|"
                  r"desodorisant|adblue|fluide|efface|lave-glace|wax|cramique|ceramique|oil-additiv")
# chimie/consommable = motif consommable ET couverture NULLE (une vraie pièce résout ≥1 SKU :
# ex. « capteur-temp-liquide-refroidissement » couvre 100% → PAS chimie malgré le mot « liquide »).
cov = defaultdict(lambda: [0, 0])   # cat -> [couverts, total]
for v in idx.values():
    cov[v["cat"]][1] += 1
    if v["legacyIds"]:
        cov[v["cat"]][0] += 1
chem_cats = sorted({c for c in cov if CHEM.search(c) and cov[c][0] == 0})
def is_chem(cat):
    return cat in chem_cats

# ── (1) index runtime compact ────────────────────────────────────────────────
# skus = identité PRIMAIRE (own branded + jumeaux primaires) ; skusTolerant = canal own_ref_tolerant
# (SÉPARÉ, cuttable seul en QA/prod si FP). no_identity = fallback V3 (mécanique sans identité).
skus, skus_tolerant = {}, {}
no_identity = {}
for raw_sku, v in idx.items():
    key = norm(raw_sku)
    if not key:
        continue
    prov = v.get("provenance", [])
    prim = sorted({p["legacyId"] for p in prov if p.get("src") != "own_ref_tolerant"})
    tol = sorted({p["legacyId"] for p in prov if p.get("src") == "own_ref_tolerant"})
    if prim:
        skus[key] = sorted(set(skus.get(key, [])) | set(prim))
    if tol:
        skus_tolerant[key] = sorted(set(skus_tolerant.get(key, [])) | set(tol))
    if not v["legacyIds"] and not is_chem(v["cat"]):   # zéro mécanique = fallback V3 (chimie exclue)
        no_identity[key] = {"cat": v["cat"], "cause": v["cause"], "shafer": v["shafer"]}

covered_keys = set(skus) | set(skus_tolerant)
res_hash = hashlib.sha1(json.dumps([skus, skus_tolerant], sort_keys=True).encode()).hexdigest()[:12]
runtime = {
    "meta": {
        "built": "2026-07-11", "resolutionVersion": res_hash,
        "skuCount": len(idx), "covered": len(covered_keys), "coveredTolerant": len(skus_tolerant),
        "noIdentityMechanical": len(no_identity),
        "note": "Builder v3 (scripts/v4_build_index.py). skus=identité primaire complète (own branded + "
                "jumeaux PRIMARY, sans cap). skusTolerant=canal own_ref_tolerant (SKU sans marque TecDoc, "
                "match exact brand-tolerant) — SÉPARÉ, cuttable seul. Re-build mensuel sur refresh TecDoc.",
    },
    "chemicalCats": chem_cats,
    "skus": skus,
    "skusTolerant": skus_tolerant,
    "noIdentity": no_identity,
}
Path("lib/matching/sku-legacy-index.json").write_text(json.dumps(runtime, ensure_ascii=False), encoding="utf-8")
print(f"index runtime écrit : {len(covered_keys)} SKU couverts (dont {len(skus_tolerant)} tolerant) · "
      f"{len(no_identity)} sans identité · {len(chem_cats)} cats chimie · resolutionVersion={res_hash}")

# ── (2) rapport fusionné « SKU sans identité TecDoc » ─────────────────────────
zc_skus = {norm(z["sku"]): z for z in zero_cross}
# 171 mécaniques ∪ 19 zéro-cross (dédup par normRef)
merged = dict(no_identity)
for k, z in zc_skus.items():
    if k not in merged:
        # récupère cat depuis l'index si présent
        cat = idx.get(z["sku"], {}).get("cat", "?")
        merged[k] = {"cat": cat, "cause": "NO_CROSS (Phase A)", "shafer": True}
    else:
        merged[k]["also_zero_cross"] = True

by_cat = defaultdict(list)
for k, m in merged.items():
    by_cat[m["cat"]].append(k)
cause_ct = Counter(m["cause"] for m in merged.values())

L = ["# SKU sans identité TecDoc — livrable versionné — 2026-07-11\n",
     "**Rôle** : population du **fallback V3** (Option 1 du gate Stage 1). Ces SKU n'ont pas d'identité "
     "pair-based (aucun `legacyArticleId` résolu) → ils gardent le chemin V3 actuel, **tagués `v3_fallback`** "
     "dans les logs runtime et le shadow-diff. **Re-testable** : à chaque re-build mensuel du builder "
     "(refresh TecDoc), cette liste est recalculée — la population doit **décroître**, pas se figer.\n",
     "Fusion de deux sources : **pièces mécaniques à zéro résolution** (builder) ∪ **SKU zéro-cross Phase A** "
     "(aucun équivalent exploitable dans le fichier Shafer). Les 97 consommables/chimie sont **hors périmètre** "
     "(pas de fitment TecDoc) et ne figurent pas ici.\n",
     f"**Total : {len(merged)} SKU** ({len(no_identity)} mécaniques builder ∪ {len(zc_skus)} zéro-cross, dédup).\n",
     "## Causes\n", "| Cause | SKU |", "|---|---:|"]
for c, n in cause_ct.most_common():
    L.append(f"| {c} | {n} |")

# note OUT_OF_LICENSE pour dossier commercial
oolic_hits = []
for raw_sku, v in idx.items():
    if v["legacyIds"] or CHEM.search(v["cat"]):
        continue
    # marques out-of-license citées dans ce SKU ?
    pass
# volume OUT_OF_LICENSE par marque (dossier commercial)
L.append("\n## Note dossier commercial — marques OUT_OF_LICENSE (hors `getBrands`)\n")
L.append(f"{len(OUT_OF_LIC)} marques hors licence détectées en Phase A. Un SKU dont TOUS les équivalents "
         "sont hors licence ne peut pas résoudre (pas d'article TecDoc accessible). "
         "Élargir la licence `getBrands` sur ces marques réduirait mécaniquement le fallback.\n")
L.append("Marques OUT_OF_LICENSE : " + ", ".join(sorted(OUT_OF_LIC)) + "\n")

L.append("## Détail par catégorie\n")
L.append("| Catégorie | SKU sans identité |")
L.append("|---|---|")
for cat, ks in sorted(by_cat.items(), key=lambda x: -len(x[1])):
    L.append(f"| {cat} ({len(ks)}) | {', '.join(sorted(ks)[:20])}{' …' if len(ks)>20 else ''} |")

Path("docs/V4_SKU_SANS_IDENTITE_TECDOC_2026-07-11.md").write_text("\n".join(L), encoding="utf-8")
print(f"rapport fusionné écrit : {len(merged)} SKU, {len(by_cat)} catégories")
