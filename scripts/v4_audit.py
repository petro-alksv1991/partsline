#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""АУДИТ V3→V4 (READ-ONLY) — обчислює дані для volets 1-2 (диференціал + матриця надійності).
Джерела: baseline_counts (99×49 shadow), baseline_diffs (per-SKU GAIN/PERTE), phase4 (740 диспозицій),
denylist/allowlist CSV. Жодного запису. Prod = V4 + denylist(приховані) + allowlist(повернені видимими)."""
import json, csv
from collections import defaultdict, Counter
from pathlib import Path

counts = [json.loads(l) for l in Path("audit_logs/v4_baseline_counts_2026-07-13.jsonl").read_text().strip().split("\n") if l.strip()]
diffs = [json.loads(l) for l in Path("audit_logs/v4_baseline_diffs_2026-07-13.jsonl").read_text().strip().split("\n") if l.strip() and '"dir"' in l]
phase4 = [json.loads(l) for l in Path("audit_logs/triage/phase4.jsonl").read_text().strip().split("\n") if l.strip()]

def load_pairs(path, refcol=0, ktcol=2):
    try: return {(r.split(",")[refcol].strip(), int(r.split(",")[ktcol])) for r in Path(path).read_text().strip().split("\n")[1:]}
    except Exception: return set()
deny = load_pairs("docs/DENYLIST_T2DUR_2026-07-14.csv") | load_pairs("docs/DENYLIST_ANDRIJ_2026-07-14.csv")
allow = load_pairs("docs/ALLOWLIST_STATUQUO_2026-07-14.csv")
# disposition par (sku,kType) depuis phase4
is_hard = lambda r: r["T2"].startswith("MISMATCH")
disp = {}
for r in phase4:
    k = (r["sku"], r["kType"])
    if r["verdict"] == "FP_PROUVÉ": disp[k] = "T2_DUR" if is_hard(r) else "CARD"
    elif r["verdict"] == "INDÉCIDABLE": disp[k] = "IND"
    elif r["verdict"] == "TP_PROBABLE": disp[k] = "TP"
andrij = load_pairs("docs/ANDRIJ_VERDICTS_2026-07-14.csv", 0, 2)

# ── GLOBAL ──
gV3 = sum(r["v3_shown"] for r in counts); gV4 = sum(r["v4_shown"] for r in counts)
gConf = sum(r["confirmed"] for r in counts); gFP = sum(r["fp_candidate"] for r in counts); gFN = sum(r["fn_candidate"] for r in counts)
gProd = gConf + gFN + len(allow)   # prod = confirmés + gains V4 + zone grise re-visible (allowlist)
print("═══ VOLET 1 — DIFFÉRENTIEL GLOBAL (shadow 99×49) ═══")
print(f"  V3 shadow    = {gV3}   (confirmés {gConf} + PERTES {gFP})")
print(f"  V4 shadow    = {gV4}   (confirmés {gConf} + GAINS {gFN})")
print(f"  PROD simulée = {gProd}   (confirmés {gConf} + GAINS {gFN} + zone grise allowlist {len(allow)})")
print(f"  Retirées V3→prod = {gV3 - gProd}   ·  Récupérées (gains V4) = {gFN}")

# ── PERTES par disposition (740 structurel + reste brut) ──
print("\n═══ Retirées : décomposition (occurrences PERTES) ═══")
perte_pairs = [(d["sku"], d["kType"]) for d in diffs if d["dir"].startswith("PERTE")]
c = Counter()
for k in perte_pairs:
    if k in disp: c["structurel_" + disp[k]] += 1
    else: c["hors_740 (non-vendable/dup)"] += 1
for k, n in c.most_common(): print(f"  {k:32} {n}")
print(f"  → denylistées (T2-dur+Andrij, cachées) = {sum(1 for k in perte_pairs if k in deny)}")
print(f"  → allowlistées (zone grise, RE-visibles) = {sum(1 for k in perte_pairs if k in allow)}")

# ── PAR CATÉGORIE ──
byslug = defaultdict(lambda: {"v3": 0, "v4": 0, "prod": 0, "gain": 0, "grey": 0})
for r in counts:
    s = byslug[r["slug"]]; s["v3"] += r["v3_shown"]; s["v4"] += r["v4_shown"]; s["gain"] += r["fn_candidate"]
allow_by_slug = Counter();
for d in diffs:
    if d["dir"].startswith("PERTE") and (d["sku"], d["kType"]) in allow: allow_by_slug[d["slug"]] += 1
for s in byslug: byslug[s]["grey"] = allow_by_slug[s]; byslug[s]["prod"] = byslug[s]["v4"] + allow_by_slug[s]
print("\n═══ PAR CATÉGORIE (top 20 par retrait V3→prod) ═══")
print(f"  {'catégorie':40} {'V3':>5} {'V4':>5} {'prod':>5} {'retir':>6} {'gains':>5} {'grise':>5}")
for s in sorted(byslug, key=lambda x: -(byslug[x]['v3'] - byslug[x]['prod']))[:20]:
    b = byslug[s]; print(f"  {s:40} {b['v3']:5} {b['v4']:5} {b['prod']:5} {b['v3']-b['prod']:6} {b['gain']:5} {b['grey']:5}")

# ── GAINS nominatifs (par catégorie, dédup SKU) ──
print("\n═══ GAINS V4 (récupérées) — par catégorie, SKU uniques ═══")
gains_by_slug = defaultdict(set)
for d in diffs:
    if d["dir"].startswith("GAIN") and d.get("sku"): gains_by_slug[d["slug"]].add(d["sku"])
for s in sorted(gains_by_slug, key=lambda x: -len(gains_by_slug[x]))[:15]:
    skus = sorted(gains_by_slug[s]); print(f"  {s:38} {len(skus):3} SKU : {', '.join(skus[:8])}{' …' if len(skus)>8 else ''}")
print(f"  FOE441D gain ? {'FOE441D' in {d.get('sku') for d in diffs if d['dir'].startswith('GAIN')}} · FOE441DH ? {'FOE441DH' in {d.get('sku') for d in diffs if d['dir'].startswith('GAIN')}}")

# ── TOP-10 véhicules impactés (V3→prod) ──
print("\n═══ TOP-10 véhicules les plus impactés (retrait V3→prod) ═══")
byveh = defaultdict(lambda: {"v3": 0, "v4": 0, "grey": 0, "plate": ""})
for r in counts:
    v = byveh[r["kType"]]; v["v3"] += r["v3_shown"]; v["v4"] += r["v4_shown"]; v["plate"] = r["plate"]
for d in diffs:
    if d["dir"].startswith("PERTE") and (d["sku"], d["kType"]) in allow: byveh[d["kType"]]["grey"] += 1
for kt in sorted(byveh, key=lambda x: -((byveh[x]['v3']) - (byveh[x]['v4'] + byveh[x]['grey'])))[:10]:
    v = byveh[kt]; prod = v["v4"] + v["grey"]; print(f"  {v['plate']:10} kt{kt:<7} V3={v['v3']:4} → prod={prod:4} (retiré {v['v3']-prod:4}, gains {v['v4']-(v['v3']-len([1 for d in diffs if d['kType']==kt and d['dir'].startswith('PERTE')]))})")

# ── VOLET 2 — MATRICE DE FIABILITÉ (strates, sur le 740 vendable + prod) ──
print("\n═══ VOLET 2 — MATRICE FIABILITÉ (strates actionnables) ═══")
strata = Counter(); strata_sku = defaultdict(set)
for r in phase4:
    k = (r["sku"], r["kType"])
    if r["verdict"] == "FP_PROUVÉ": st = "FP prouvé T2-dur" if is_hard(r) else "FP prouvé cardinalité"
    elif r["verdict"] == "INDÉCIDABLE": st = "Indécidé (statu-quo/backlog)"
    elif r["verdict"] == "TP_PROBABLE": st = "TP probable (statu-quo)"
    else: st = "?"
    strata[st] += 1; strata_sku[st].add(r["sku"])
# validé humain = Andrij (12) + legacy incompatible
strata["Validé humain (Andrij+legacy)"] = len(andrij)
for st, n in strata.most_common(): print(f"  {st:34} {n:4} occ · {len(strata_sku.get(st,[])) or n:4} SKU")
print(f"\n  Prod affiche ~{gProd} pièces : confirmées {gConf} + gains {gFN} + zone grise protégée {len(allow)}")
