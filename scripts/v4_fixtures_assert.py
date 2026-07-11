#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Assertions de non-régression fixtures (builder v3), lues depuis le shadow fixtures.
SENTINELLES anti-pollution : FE33826D & FM921 doivent rester ABSENTS (PERTE = v4 cache) sous full-primary
= preuve que l'anti-FP tient sans cap. FN cap : FOE441D/FOE441DH/SB23723 doivent être PRÉSENTS (récupérés).
Le trio Mégane (101654/FM834/FCS921) est niveau route (overrides inchangés)."""
import json, sys
from pathlib import Path

diffs = [json.loads(l) for l in open("audit_logs/v4_shadow.jsonl") if l.strip() and '"dir"' in l]
perte = {(d["sku"], d["kType"]) for d in diffs if "PERTE" in d["dir"]}

# (sku, kType, attendu_absent) : absent=True → doit être PERTE (v4 cache) ; absent=False → NE doit PAS être perte
checks = [
    ("FE33826D", 31536, True, "SENTINELLE anti-pollution"),
    ("FE33826D", 117855, True, "SENTINELLE anti-pollution"),
    ("FM921", 31536, True, "SENTINELLE anti-pollution"),
    ("FM921", 117855, True, "SENTINELLE anti-pollution"),
    ("FOE441D", 106266, False, "FN cap récupéré"),
    ("FOE441DH", 106266, False, "FN cap récupéré"),
    ("SB23723", 101110, False, "FN cap récupéré"),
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
