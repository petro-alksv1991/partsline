#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""POC linkageCriteria (quick win 3) — READ-ONLY, offline TecDoc, zéro écriture DB/prod.
Mesure sur le backlog INDÉCIDABLE (filtres-air + roulements) :
  A) les paires backlog sont-elles LIÉES à leur kType ? (via legacyArticleIds)
  B) couverture réelle des linkageCriteria sur le SET LIÉ + types distinctifs + mandatory, par catégorie.
Verdict → docs/POC_LINKAGE_CRITERIA_2026-07-15.md. Usage : python3 scripts/v4_poc_linkage_criteria.py"""
import json, importlib.util
from collections import Counter
from pathlib import Path

spec = importlib.util.spec_from_file_location("v4_triage", str(Path(__file__).with_name("v4_triage.py")))
tri = importlib.util.module_from_spec(spec); spec.loader.exec_module(tri)
libidx = json.load(open("lib/matching/sku-legacy-index.json"))
rows = [json.loads(l) for l in open("audit_logs/triage/phase4.jsonl") if l.strip()]
SL = {"filtres-air", "roulement-de-roue-et-moyeu-de-roue"}

def legacy_ids(sku):
    e = libidx["skus"].get(sku) or libidx.get("skusTolerant", {}).get(sku)
    return e if isinstance(e, list) else []

def linked_articles(kt, per=400):
    b = {"getArticles": {"articleCountry": "FR", "provider": tri.PROV, "lang": "fr", "perPage": per, "page": 1,
                         "linkageTargetId": kt, "linkageTargetType": "P", "includeAll": True}}
    return tri.post(b).get("articles") or []

def cat_of(a):
    for g in (a.get("genericArticles") or []):
        d = (g.get("genericArticleDescription") or "").lower()
        if "filtre" in d and "air" in d and "habitacle" not in d: return "filtres-air"
        if "roulement" in d or "moyeu" in d or "wheel bearing" in d or "wheel hub" in d: return "roulements"
    return None

sample = [(r["sku"], r["kType"]) for r in rows if r["verdict"] == "INDÉCIDABLE" and r["slug"] in SL]
kts = sorted({kt for _, kt in sample})
print(f"Échantillon : {len(sample)} paires · {len({s for s,_ in sample})} SKU · {len(kts)} kTypes")

# ── A) backlog lié ? ──
print("\n=== A) paires backlog liées à leur kType ? ===")
linked = 0
for sku, kt in sample[:20]:
    ids = legacy_ids(sku)
    if not ids: continue
    n = tri.post({"getArticles": {"articleCountry": "FR", "provider": tri.PROV, "lang": "fr", "perPage": 3, "page": 1,
                  "legacyArticleIds": ids[:1000], "linkageTargetId": kt, "linkageTargetType": "P"}}).get("totalMatchingArticles") or 0
    if n > 0: linked += 1
print(f"  liés : {linked}/20  (attendu 0 — INDÉCIDABLE ⊂ PERTES = V4-caché = non-lié)")

# ── B) couverture linkageCriteria sur le set LIÉ, par catégorie ──
print("\n=== B) linkageCriteria sur le SET LIÉ (14 kTypes) ===")
per = {c: {"lk": 0, "crit": 0, "mand": 0, "types": Counter()} for c in ("filtres-air", "roulements")}
tot_lk = tot_crit = 0
for kt in kts[:14]:
    for a in linked_articles(kt):
        c = cat_of(a)
        for l in (a.get("linkages") or []):
            tot_lk += 1
            lc = l.get("linkageCriteria") or []
            if lc: tot_crit += 1
            if not c: continue
            per[c]["lk"] += 1
            if lc: per[c]["crit"] += 1
            for x in lc:
                if x.get("isMandatory"): per[c]["mand"] += 1
                per[c]["types"][x.get("criteriaDescription") or str(x.get("criteriaId"))] += 1
print(f"  COUVERTURE globale : {tot_crit}/{tot_lk} = {100*tot_crit/max(tot_lk,1):.1f}%")
for c, d in per.items():
    cov = 100 * d["crit"] / max(d["lk"], 1)
    print(f"  {c:12} : {d['crit']}/{d['lk']} = {cov:.1f}% couverture · mandatory={d['mand']} · "
          f"top={', '.join(f'{k}({n})' for k,n in d['types'].most_common(4))}")
print("\n→ verdict complet : docs/POC_LINKAGE_CRITERIA_2026-07-15.md")
