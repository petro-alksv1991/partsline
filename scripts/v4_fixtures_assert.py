#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Асерти нерегресії fixtures (builder v3), читаються з shadow fixtures.
СЕНТИНЕЛІ анти-забруднення: FE33826D & FM921 мусять лишатись ВІДСУТНІ (PERTE = v4 ховає) під full-primary
= доказ, що анти-FP тримається без cap. FN cap: FOE441D/FOE441DH/SB23723 мусять бути ПРИСУТНІ (відновлені).
Тріо Mégane (101654/FM834/FCS921) — на рівні роуту (overrides без змін)."""
import json, sys
from pathlib import Path

diffs = [json.loads(l) for l in open("audit_logs/v4_shadow.jsonl") if l.strip() and '"dir"' in l]
perte = {(d["sku"], d["kType"]) for d in diffs if "PERTE" in d["dir"]}

# (sku, kType, attendu_absent): absent=True → має бути PERTE (v4 ховає); absent=False → НЕ має бути perte
checks = [
    ("FE33826D", 31536, True, "СЕНТИНЕЛЬ анти-забруднення"),
    ("FE33826D", 117855, True, "СЕНТИНЕЛЬ анти-забруднення"),
    ("FM921", 31536, True, "СЕНТИНЕЛЬ анти-забруднення"),
    ("FM921", 117855, True, "СЕНТИНЕЛЬ анти-забруднення"),
    ("FOE441D", 106266, False, "FN cap відновлений"),
    ("FOE441DH", 106266, False, "FN cap відновлений"),
    ("SB23723", 101110, False, "FN cap відновлений"),
]
ok = True
print("=== ASSERTIONS FIXTURES (shadow V3 vs V4) ===")
for sku, kt, want_absent, why in checks:
    is_perte = (sku, kt) in perte
    passed = is_perte if want_absent else not is_perte
    ok = ok and passed
    state = "ABSENT(perte)" if is_perte else "présent"
    print(f"  [{'OK ' if passed else 'FAIL'}] {sku} kt{kt} → {state} · attendu {'ABSENT' if want_absent else 'PRÉSENT'} ({why})")

# ── assertions de COUVERTURE (intégrité de l'index figé) ──
print("=== ASSERTIONS COUVERTURE (index) ===")
idx = json.loads(Path("lib/matching/sku-legacy-index.json").read_text())
cov_checks = [
    ("index charge + skus non vide", len(idx.get("skus", {})) > 0),
    ("canal skusTolerant présent", "skusTolerant" in idx),
    ("resolutionVersion présent", bool(idx.get("meta", {}).get("resolutionVersion"))),
    ("couverts ≥ 4500", idx.get("meta", {}).get("covered", 0) >= 4500),
    ("chemicalCats non vide", len(idx.get("chemicalCats", [])) > 0),
    ("shadow fixtures a tourné (≥5 kTypes)", len({d["kType"] for d in diffs}) >= 5),
]
for label, passed in cov_checks:
    ok = ok and passed
    print(f"  [{'OK ' if passed else 'FAIL'}] {label}")

print("\nRÉSULTAT :", "✅ TOUTES LES ASSERTIONS PASSENT" if ok else "❌ ÉCHEC")
sys.exit(0 if ok else 1)
