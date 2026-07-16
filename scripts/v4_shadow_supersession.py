#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""SHADOW supersession (quick win 2) — READ-ONLY, offline, N'ÉCRIT PAS l'index prod.
Mesure le gain d'un builder augmenté de includeReplacedByArticles/includeReplacesArticles (+ searchType=5
pour la RÉCUPÉRATION d'identité des SKU sans legacyId). Diff vs l'index prod actuel :
  (1) SKU couverts qui gagnent des LIENS (legacyIds additionnels via la chaîne de remplacement) ;
  (2) SKU sans identité qui GAGNENT une identité via searchType=5 (Replaced Number).
Échantillonné (borné en appels) → projection catalogue. Usage : python3 scripts/v4_shadow_supersession.py [N]"""
import json, ssl, sys, urllib.request, random
from pathlib import Path

env = {}
for ln in Path(".env").read_text().splitlines():
    ln = ln.strip()
    if "=" in ln and not ln.startswith("#"):
        k, v = ln.split("=", 1); env[k] = v.strip().strip('"').strip("'")
KEY = env["TECDOC_API_KEY"]; PROV = int(env["TECDOC_PROVIDER_ID"])
EP = env.get("TECDOC_BASE_URL", "https://webservice.tecalliance.services/pegasus-3-0").rstrip("/") + "/services/TecdocToCatDLB.jsonEndpoint"
CTX = ssl.create_default_context(); CTX.check_hostname = False; CTX.verify_mode = ssl.CERT_NONE
def post(b):
    r = urllib.request.Request(EP, data=json.dumps(b).encode(), headers={"Content-Type": "application/json", "X-Api-Key": KEY})
    return json.loads(urllib.request.urlopen(r, context=CTX, timeout=60).read())
def legacy_of(articles):
    return sorted({g.get("legacyArticleId") for a in (articles or []) for g in (a.get("genericArticles") or []) if g.get("legacyArticleId") is not None})

N = int(sys.argv[1]) if len(sys.argv) > 1 else 150
random.seed(20260715)
libidx = json.load(open("lib/matching/sku-legacy-index.json"))
covered = set(libidx["skus"]) | set(libidx.get("skusTolerant", {}))
chem = set(libidx.get("chemicalCats", []))
cache = json.load(open("docs/cross-artifacts/pair_resolve_cache.json"))

# ── ensembles ──
all_codes = []
for l in Path("/tmp/allstock.tsv").read_text().splitlines():
    c = l.split("\t");
    if len(c) >= 2: all_codes.append((c[0], c[1]))
noident = [code for cat, code in all_codes if code and code not in covered and cat not in chem]
cov_pairs = [k for k, v in cache.items() if v and "|" in k and not k.startswith("T|")]
random.shuffle(noident); random.shuffle(cov_pairs)

# ── (1) SKU couverts : gain de LIENS via replacedBy/replaces ──
print(f"=== (1) LIENS additionnels sur {N} pièces couvertes (include replacedBy/replaces) ===")
with_repl = gained_links = extra_ids_total = 0
for k in cov_pairs[:N]:
    did, ref = k.split("|", 1)
    try: did = int(did)
    except: continue
    base = set(cache[k])
    b = {"getArticles": {"articleCountry": "FR", "provider": PROV, "lang": "fr", "perPage": 2, "page": 1,
         "searchQuery": ref, "searchType": 0, "searchMatchType": "exact", "dataSupplierIds": [did],
         "includeGenericArticles": True, "includeReplacedByArticles": True, "includeReplacesArticles": True}}
    a = (post(b).get("articles") or [None])[0]
    if not a: continue
    repls = (a.get("replacedByArticles") or []) + (a.get("replacesArticles") or [])
    if not repls: continue
    with_repl += 1
    aug = set()
    for rr in repls[:6]:
        rn, rdid = rr.get("articleNumber"), rr.get("dataSupplierId")
        if not rn: continue
        rb = {"getArticles": {"articleCountry": "FR", "provider": PROV, "lang": "fr", "perPage": 2, "page": 1,
              "searchQuery": rn, "searchType": 0, "searchMatchType": "exact", "includeGenericArticles": True,
              **({"dataSupplierIds": [rdid]} if rdid else {})}}
        aug |= set(legacy_of(post(rb).get("articles")))
    extra = aug - base
    if extra: gained_links += 1; extra_ids_total += len(extra)
print(f"  avec replacedBy/replaces : {with_repl}/{N} ({100*with_repl/N:.1f}%)")
print(f"  gagnent ≥1 legacyId NOUVEAU : {gained_links}/{N} ({100*gained_links/N:.1f}%) · legacyIds additionnels totaux : {extra_ids_total}")

# ── (2) SKU SANS identité : récupération via searchType=5 (Replaced Number) + 4 (Replacement) ──
M = min(N, len(noident))
print(f"\n=== (2) RÉCUP identité sur {M} SKU sans legacyId (searchType=5/4) — total sans-identité≈{len(noident)} ===")
recovered = 0; ex = []
for code in noident[:M]:
    ids = set()
    for st in (5, 4):
        b = {"getArticles": {"articleCountry": "FR", "provider": PROV, "lang": "fr", "perPage": 3, "page": 1,
             "searchQuery": code, "searchType": st, "searchMatchType": "exact", "includeGenericArticles": True}}
        try: ids |= set(legacy_of(post(b).get("articles")))
        except Exception: pass
    if ids:
        recovered += 1
        if len(ex) < 8: ex.append((code, len(ids)))
print(f"  récupèrent une identité : {recovered}/{M} ({100*recovered/M:.1f}%)")
for c, n in ex: print(f"    {c} → {n} legacyId(s) via supersession")

# ── projection ──
print("\n=== PROJECTION catalogue ===")
print(f"  liens : ~{100*gained_links/N:.1f}% des {len(covered)} couverts ≈ {round(len(covered)*gained_links/N)} SKU gagneraient des liens")
print(f"  identité : ~{100*recovered/M:.1f}% des {len(noident)} sans-identité ≈ {round(len(noident)*recovered/M)} SKU récupéreraient une identité")
