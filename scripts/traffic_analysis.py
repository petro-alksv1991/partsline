#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""GRAND TEST TRAFIC — calcul (READ-ONLY, zéro écriture DB/override/git). Combine baseline 99-panel +
shadow trafic 60-hors-panel, pondère par recherches (lookups), applique les overrides.
Modèle (exact via diffs) : a=V3, b=V4 ; c=V3+overrides, d=V4+overrides ;
  c = a − Σ(deny∩PERTE) + Σ(allow∩GAIN) ;  d = b − Σ(deny∩GAIN) + Σ(allow∩PERTE).
  EXTRA(OFF) = PERTEs ∖ overrides (FP que seul V4 cache) ; LESS(OFF) = GAINs ∖ overrides (gains V4 perdus).
Sorties : tableau par catégorie (brut+pondéré), top-20 véh divergence, catégories vidées à tort, synthèse ON/OFF."""
import json, csv, glob
from collections import defaultdict, Counter
from pathlib import Path

W = json.load(open("audit_logs/traffic_weights.json"))              # {kType(str): recherches}
w = lambda kt: W.get(str(kt), 0)
traf_kts = {int(k) for k in W}

# panel 99 kTypes
panel = set()
for l in open("audit_logs/v4_baseline_counts_2026-07-13.jsonl"):
    if l.strip(): panel.add(json.loads(l)["kType"])

# ── counts combinés : baseline pour in-panel, shadow trafic pour out-panel ──
def load_counts(path, keep):
    d = {}
    for l in open(path):
        if not l.strip(): continue
        r = json.loads(l); kt = r["kType"]
        if kt in keep: d[(kt, r["slug"])] = r
    return d
counts = load_counts("audit_logs/v4_baseline_counts_2026-07-13.jsonl", panel & traf_kts)
counts.update(load_counts("audit_logs/v4_shadow_counts.jsonl", traf_kts - panel))

# ── diffs combinés (per-SKU PERTE/GAIN) ──
def load_diffs(path, keep):
    out = []
    for l in open(path):
        if l.strip() and '"dir"' in l:
            r = json.loads(l)
            if r["kType"] in keep: out.append(r)
    return out
diffs = load_diffs("audit_logs/v4_baseline_diffs_2026-07-13.jsonl", panel & traf_kts)
diffs += load_diffs("audit_logs/v4_shadow.jsonl", traf_kts - panel)

# ── overrides ──
def norm(s): return "".join(ch for ch in str(s).upper() if ch.isalnum())
deny = set(); allow = set()
for f in glob.glob("docs/DENYLIST_*.csv"):
    for r in csv.reader(open(f)):
        if r and r[0] != "ref":
            try: deny.add((norm(r[0]), int(r[2])))
            except: pass
for r in csv.reader(open("docs/ALLOWLIST_STATUQUO_2026-07-14.csv")):
    if r and r[0] != "ref":
        try: allow.add((norm(r[0]), int(r[2])))
        except: pass

# per (kType,slug) : listes PERTE/GAIN de SKU
perte = defaultdict(list); gain = defaultdict(list)
for r in diffs:
    key = (r["kType"], r["slug"]); sk = norm(r.get("sku"))
    (perte if r["dir"].startswith("PERTE") else gain)[key].append((sk, r.get("sku"), r.get("path"), r.get("v3reason")))

def covered(sk, kt): return (sk, kt) in deny or (sk, kt) in allow

# ── agrégats ──
by_cat = defaultdict(lambda: {"a":0,"b":0,"c":0,"d":0,"aw":0,"bw":0,"cw":0,"dw":0,"extra":0,"less":0,"extra_w":0,"less_w":0})
tot = {"a":0,"b":0,"c":0,"d":0,"aw":0,"bw":0,"cw":0,"dw":0,"extra":0,"less":0,"extra_w":0,"less_w":0}
veh_div = defaultdict(float); veh_meta = {}
extra_combos = []; less_combos = []; emptied = []
combos = set(counts) | set(perte) | set(gain)
for (kt, slug) in combos:
    cnt = counts.get((kt, slug), {"v3_shown":0,"v4_shown":0})
    a, b = cnt["v3_shown"], cnt["v4_shown"]
    P = perte[(kt, slug)]; G = gain[(kt, slug)]
    deny_P = sum(1 for sk,*_ in P if (sk,kt) in deny); allow_P = sum(1 for sk,*_ in P if (sk,kt) in allow)
    deny_G = sum(1 for sk,*_ in G if (sk,kt) in deny); allow_G = sum(1 for sk,*_ in G if (sk,kt) in allow)
    c = a - deny_P + allow_G
    d = b - deny_G + allow_P
    extra = sum(1 for sk,*_ in P if not covered(sk, kt))      # FP visibles OFF, cachés ON
    less  = sum(1 for sk,*_ in G if not covered(sk, kt))      # gains V4 perdus OFF
    wt = w(kt)
    for k,v in [("a",a),("b",b),("c",c),("d",d),("extra",extra),("less",less)]:
        by_cat[slug][k]+=v; tot[k]+=v
        by_cat[slug][k+"_w" if k in("extra","less") else k+"w"]+=v*wt; tot[k+"_w" if k in("extra","less") else k+"w"]+=v*wt
    veh_div[kt]+= abs(c-d)*wt; veh_meta[kt]=cnt.get("plate","")
    if extra: extra_combos.append((kt,slug,extra,wt,[s for sk,s,*_ in P if not covered(sk,kt)]))
    if less: less_combos.append((kt,slug,less,wt,[s for sk,s,*_ in G if not covered(sk,kt)]))
    if c==0 and b>0: emptied.append((kt,slug,b,wt))   # vidé sous OFF alors que V4 remplirait

# ── impression ──
print("═══ VOLET 1 — TABLEAU PAR CATÉGORIE (brut | pondéré recherches) ═══")
print(f"{'catégorie':40} {'V3':>5}{'V4':>5}{'c=OFF':>7}{'d=ON':>6} | {'V3·w':>6}{'V4·w':>6}{'c·w':>6}{'d·w':>6}")
for s in sorted(by_cat, key=lambda x:-(by_cat[x]['cw']+by_cat[x]['dw'])):
    b=by_cat[s]
    if b['a']+b['b']==0: continue
    print(f"  {s:38} {b['a']:5}{b['b']:5}{b['c']:7}{b['d']:6} | {b['aw']:6}{b['bw']:6}{b['cw']:6}{b['dw']:6}")
print(f"  {'TOTAL':38} {tot['a']:5}{tot['b']:5}{tot['c']:7}{tot['d']:6} | {tot['aw']:6}{tot['bw']:6}{tot['cw']:6}{tot['dw']:6}")

print("\n═══ VOLET 4 — SYNTHÈSE RALLUMAGE (OFF vs ON, pondéré recherches) ═══")
print(f"  EN TROP sous OFF (FP réapparus, hors overrides) : {tot['extra']} occ · pondéré {tot['extra_w']}")
print(f"  EN MOINS sous OFF (gains V4 perdus, hors overrides) : {tot['less']} occ · pondéré {tot['less_w']}")
print("\n  5 combos EN TROP (FP visibles OFF) les + pondérés :")
for kt,slug,n,wt,refs in sorted(extra_combos,key=lambda x:-x[2]*x[3])[:5]:
    print(f"    {veh_meta.get(kt,'')} kt{kt} [{slug[:24]}] ×{n} FP (w={wt}) ex={refs[:3]}")
print("  5 combos EN MOINS (gains perdus OFF) les + pondérés :")
for kt,slug,n,wt,refs in sorted(less_combos,key=lambda x:-x[2]*x[3])[:5]:
    print(f"    {veh_meta.get(kt,'')} kt{kt} [{slug[:24]}] ×{n} gains (w={wt}) ex={refs[:3]}")

print("\n═══ VOLET 3b — TOP-20 VÉHICULES divergence V3/V4 pondérée ═══")
for kt in sorted(veh_div,key=lambda x:-veh_div[x])[:20]:
    print(f"  {veh_meta.get(kt,''):10} kt{kt:<7} divergence pondérée = {veh_div[kt]:.0f} (w={w(kt)})")

print(f"\n═══ VOLET 3a — CATÉGORIES VIDÉES À TORT (c=0 sous OFF mais V4>0) : {len(emptied)} combos ═══")
for kt,slug,b,wt in sorted(emptied,key=lambda x:-x[2]*x[3])[:15]:
    print(f"  {veh_meta.get(kt,''):10} kt{kt:<7} [{slug[:26]}] V4 remplirait {b} (w={wt})")

json.dump({"extra_combos":[[k,s,n,wt] for k,s,n,wt,_ in extra_combos],
           "less_combos":[[k,s,n,wt] for k,s,n,wt,_ in less_combos]},
          open("audit_logs/traffic_decision.json","w"))
print("\n(sauvé audit_logs/traffic_decision.json)")
