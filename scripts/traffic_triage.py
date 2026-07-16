#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""GRAND TEST TRAFIC — VOLET 2 : triage T1/T2/T4 des PERTES V4 des véhicules HORS panel, NON couvertes
par denylist/allowlist. Mêmes règles que les 740 (Shafer jamais TP auto, NO_DATA≠MATCH, calibration intacte).
READ-ONLY, dry-run (aucun apply). Sortie : distribution + CSV FP prouvés + liste indécidables (extension Andrij)."""
import json, csv, glob, importlib.util
from collections import Counter
from pathlib import Path

spec = importlib.util.spec_from_file_location("v4_triage", "scripts/v4_triage.py")
tri = importlib.util.module_from_spec(spec); spec.loader.exec_module(tri)
norm = lambda s: "".join(c for c in str(s).upper() if c.isalnum())

panel = {json.loads(l)["kType"] for l in open("audit_logs/v4_baseline_counts_2026-07-13.jsonl") if l.strip()}
# overrides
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
# counts_map (T1) : baseline + shadow trafic
counts = {}
for p in ("audit_logs/v4_baseline_counts_2026-07-13.jsonl", "audit_logs/v4_shadow_counts.jsonl"):
    for l in open(p):
        if l.strip():
            d = json.loads(l); counts[(d["kType"], d["slug"])] = d["v3_shown"]

# PERTES hors-panel non couvertes
pertes = []
for l in open("audit_logs/v4_shadow.jsonl"):
    if l.strip() and '"dir"' in l and "PERTE" in l:
        r = json.loads(l)
        if r["kType"] in panel: continue                              # hors-panel seulement
        sk = norm(r.get("sku"))
        if (sk, r["kType"]) in deny or (sk, r["kType"]) in allow: continue   # déjà couvert
        pertes.append((r["sku"], r["kType"], r["slug"]))
# dédup
seen = set(); pertes = [p for p in pertes if p[:2] not in seen and not seen.add(p[:2])]
print(f"PERTES hors-panel NON couvertes à trier : {len(pertes)} paires ({len({s for s,_,_ in pertes})} SKU)")

dist = Counter(); fp_rows = []; ind_rows = []
for i, (sku, kt, slug) in enumerate(pertes):
    r = tri.triage(sku, kt, slug, counts)
    v = r["verdict"]; dist[v] += 1
    if v == "FP_PROUVÉ":
        reason = r["T2"].split("(", 1)[1].rstrip(")").replace(",", ".") if "(" in r["T2"] and "MISMATCH" in r["T2"] else r["T1"]
        fp_rows.append([sku, r.get("identity", "").split(" ")[0], kt, "", slug, r.get("shafer") and "PONT" or "OE_BRAND", "T2_DUR" if "MISMATCH" in r["T2"] else "CARD", reason, "2026-07-15"])
    elif v == "INDÉCIDABLE":
        ind_rows.append([sku, r.get("identity",""), kt, slug, r.get("shafer")])
    if (i+1) % 40 == 0: print(f"  … {i+1}/{len(pertes)}")

print("\n═══ DISTRIBUTION (hors-panel) ═══")
for k, n in dist.most_common(): print(f"  {k:16} {n}")

# CSV FP prouvés (dry-run, SANS apply)
if fp_rows:
    with open("docs/DENYLIST_TRAFIC_HORSPANEL_2026-07-15.csv", "w") as f:
        w = csv.writer(f); w.writerow(["ref","marque","ktype","vehicule","categorie","canal","preuve","raison_brute","date"])
        w.writerows(fp_rows)
    print(f"\n→ dry-run CSV : docs/DENYLIST_TRAFIC_HORSPANEL_2026-07-15.csv ({len(fp_rows)} FP prouvés) — SANS APPLY")
# liste indécidables
if ind_rows:
    with open("docs/ANDRIJ_TRAFIC_HORSPANEL_2026-07-15.csv", "w") as f:
        w = csv.writer(f); w.writerow(["sku","identite_tecdoc","ktype","categorie","shafer"])
        w.writerows(ind_rows)
    print(f"→ indécidables (extension Andrij) : docs/ANDRIJ_TRAFIC_HORSPANEL_2026-07-15.csv ({len(ind_rows)})")
