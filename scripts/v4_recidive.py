#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Скан РЕЦИДИВУ одного SKU: на яких véhicules V4 його показує (panel) + чи T2-DUR доводить FP.
Для Shafer-деталі T2 MISMATCH — ЄДИНИЙ шлях до FP_PROUVÉ (пор. verdict() у v4_triage). READ-ONLY,
жодного запису DB. Витягує кандидати panel із baseline_diffs, ганяє triage() по кожному kType.
Пише dry-run CSV (docs/DENYLIST_<SKU>_RECIDIVE_<date>.csv) для явного GO — НЕ застосовує нічого.

  Використання: python3 scripts/v4_recidive.py SB24008 plaquettes-de-frein 2026-07-15
"""
import json, sys
from pathlib import Path
from collections import defaultdict

sys.argv_backup = sys.argv[:]            # v4_triage._cli() під __main__ — імпорт лишень визначення
import importlib.util
spec = importlib.util.spec_from_file_location("v4_triage", str(Path(__file__).with_name("v4_triage.py")))
tri = importlib.util.module_from_spec(spec); spec.loader.exec_module(tri)

SKU = sys.argv[1] if len(sys.argv) > 1 else "SB24008"
SLUG = sys.argv[2] if len(sys.argv) > 2 else "plaquettes-de-frein"
DATE = sys.argv[3] if len(sys.argv) > 3 else "2026-07-15"
ALREADY = set(int(x) for x in (sys.argv[4].split(",") if len(sys.argv) > 4 else ["119852"]))  # вже в denylist

# 1) кандидати panel: усі (kType,plate) де SKU фігурує у diffs (V4 показує / приховує)
cand = {}
for l in Path("audit_logs/v4_baseline_diffs_2026-07-13.jsonl").read_text().splitlines():
    if SKU in l:
        d = json.loads(l)
        if d.get("slug") == SLUG:
            cand[d["kType"]] = {"plate": d.get("plate"), "dir": d.get("dir")}

# 2) counts_map для T1 (там де panel його має)
counts = {}
for l in Path("audit_logs/v4_baseline_counts_2026-07-13.jsonl").read_text().strip().split("\n"):
    if l.strip():
        d = json.loads(l); counts[(d["kType"], d["slug"])] = d["v3_shown"]

# 3) T2 по кожному véhicule
print(f"\n═══ RÉCIDIVE {SKU} [{SLUG}] — {len(cand)} combos panel (V4-liés) ═══")
print(f"  identité pièce = résolution triage (Shafer → jumeau cross)\n")
rows = []
piece = tri.piece_identity(SKU)
if piece is None:
    print("⛔ pièce sans identité résolvable — abort"); sys.exit(2)
print(f"  pièce : {piece['ref']} · dims={ {k: v['raw'] for k,v in piece['crit'].items()} }\n")
mism_rows = []
for kt in sorted(cand):
    r = tri.triage(SKU, kt, SLUG, counts)
    tag = "★ DÉJÀ denylist" if kt in ALREADY else ""
    flag = "🔴 FP" if r["verdict"] == "FP_PROUVÉ" else ("· IND" if r["verdict"] == "INDÉCIDABLE" else "· "+r["verdict"])
    print(f"  kt{kt:<7} {cand[kt]['plate']:12} ref_n={r.get('ref_n',0):3} {flag:16} T2={r.get('T2','?')[:70]} {tag}")
    if r["verdict"] == "FP_PROUVÉ" and kt not in ALREADY:
        mism_rows.append((kt, cand[kt]["plate"], r))

# 4) dry-run CSV (для GO — НЕ застосовується тут)
print(f"\n═══ FP PROUVABLES ADDITIONNELS (hors {sorted(ALREADY)}) : {len(mism_rows)} ═══")
if mism_rows:
    out = Path(f"docs/DENYLIST_{SKU}_RECIDIVE_{DATE}.csv")
    with out.open("w", encoding="utf-8") as f:
        f.write("ref,marque,ktype,vehicule,categorie,canal,preuve,raison_brute,date\n")
        for kt, plate, r in mism_rows:
            reason = r["T2"].split("(", 1)[1].rstrip(")").replace(",", ".") if "(" in r["T2"] else "T2_DUR"
            f.write(f"{SKU},Shafer,{kt},{plate},{SLUG},v4_pair,T2_DUR,{reason},{DATE}\n")
    print(f"  → dry-run CSV écrit : {out} ({len(mism_rows)} paires) — APPLY EN ATTENTE DE GO")
    for kt, plate, r in mism_rows:
        print(f"    · {SKU}·kt{kt} ({plate}) — {r['T2']}")
else:
    print("  aucun FP additionnel prouvable par T2-dur sur le panel.")
