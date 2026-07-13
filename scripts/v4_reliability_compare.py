#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Порівнює два тести надійності (before/after) рядок-у-рядок: дельта глобальна + за категорією.
Використання: python3 scripts/v4_reliability_compare.py <before.json> <after.json>"""
import json, sys
from pathlib import Path

a = json.loads(Path(sys.argv[1]).read_text()); b = json.loads(Path(sys.argv[2]).read_text())
ga, gb = a["global"], b["global"]
print(f"# Дельта надійності : {a['tag']} → {b['tag']}  ({a['vehicules']} авто, {a['combos']} combos)\n")
print("## Глобально")
for k, lbl in [("conf_rate", "taux confirmation %"), ("fp_rate", "FP-candidats %"), ("fp_candidate", "FP nb"),
               ("fn_candidate", "FN nb"), ("cardinality_excess", "excès cardinalité"),
               ("fp_shafer", "FP Shafer (pont)"), ("fp_nonshafer", "FP non-Shafer (OE)")]:
    va, vb = ga.get(k, 0), gb.get(k, 0)
    print(f"  {lbl:26} {va} → {vb}  (Δ {vb - va:+})")

print("\n## Par catégorie (Δ taux de confirmation, tri par |Δ|)")
rows = []
for s in set(a["by_category"]) | set(b["by_category"]):
    ca = a["by_category"].get(s, {}); cb = b["by_category"].get(s, {})
    if (ca.get("v3", 0) + cb.get("v3", 0)) >= 10:
        rows.append((s, ca.get("conf_rate", 0), cb.get("conf_rate", 0), ca.get("fp", 0), cb.get("fp", 0)))
print("| Catégorie | conf% before | conf% after | Δ | FP before | FP after |")
print("|---|--:|--:|--:|--:|--:|")
for s, ra, rb, fa, fb in sorted(rows, key=lambda x: -abs(x[2] - x[1])):
    print(f"| {s} | {ra} | {rb} | {rb - ra:+.0f} | {fa} | {fb} |")
