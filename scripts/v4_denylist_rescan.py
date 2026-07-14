#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""RE-SCAN denylist T2-dur після фіксу ієрархії типів (варіанти вугілля ⊆ 'charbon actif').
Ганяє оновлений triage() по кожному запису filtre-d-habitacle denylist (ЄДИНА категорія, яку
фікс може зачепити — інші типи фільтрів без вугільних варіантів). Шукає вердикти, що трималися
ЛИШЕ на mismatch типу, тепер толерованому (без розмірної підпори) → кандидати на rollback.
READ-ONLY, dry-run. Валідує також кейс SAK306·kt119852 (Doblo), заради якого фікс і зроблено."""
import json, csv, sys
from pathlib import Path
import importlib.util
spec = importlib.util.spec_from_file_location("v4_triage", str(Path(__file__).with_name("v4_triage.py")))
tri = importlib.util.module_from_spec(spec); spec.loader.exec_module(tri)

counts = {}
for l in Path("audit_logs/v4_baseline_counts_2026-07-13.jsonl").read_text().strip().split("\n"):
    if l.strip():
        d = json.loads(l); counts[(d["kType"], d["slug"])] = d["v3_shown"]

# 0) валідація фіксу на кейсі Doblo (SAK306·kt119852) — до фіксу був FP_PROUVÉ (type-only)
print("═══ VALIDATION FIX (Doblo SAK306·kt119852) ═══")
r = tri.triage("SAK306", 119852, "filtre-d-habitacle", counts)
print(f"  SAK306·kt119852 → verdict={r['verdict']}  T2={r.get('T2')}")
print(f"  {'✅ flip FP→non-FP (fix OK)' if r['verdict']!='FP_PROUVÉ' else '⛔ TOUJOURS FP (fix inopérant)'}\n")

# 1) re-scan filtre-d-habitacle denylist
rows = list(csv.reader(Path("docs/DENYLIST_T2DUR_2026-07-14.csv").read_text(encoding="utf-8").splitlines()))[1:]
cab = [(r[0], int(r[2]), r[7]) for r in rows if r[4] == "filtre-d-habitacle"]
seen = set(); cab = [(s, k, raw) for s, k, raw in cab if (s, k) not in seen and not seen.add((s, k))]
print(f"═══ RE-SCAN denylist filtre-d-habitacle : {len(cab)} paires (sku,kType) uniques ═══\n")
candidates = []
for sku, kt, raw in cab:
    r = tri.triage(sku, kt, "filtre-d-habitacle", counts)
    now_fp = r["verdict"] == "FP_PROUVÉ"
    flag = "★ TYPE-ONLY → ROLLBACK?" if not now_fp else "· reste FP (dimension)"
    print(f"  {sku:14} kt{kt:<7} new={r['verdict']:12} {flag}")
    print(f"       old_raison : {raw[:90]}")
    print(f"       new_T2     : {r.get('T2','?')[:90]}")
    if not now_fp:
        candidates.append((sku, kt, raw, r))

print(f"\n═══ CANDIDATS ROLLBACK (verdict reposait UNIQUEMENT sur un type désormais toléré) : {len(candidates)} ═══")
if candidates:
    for sku, kt, raw, r in candidates:
        print(f"  · {sku}·kt{kt} — new={r['verdict']} · old='{raw[:70]}'")
    print("\n  → rollback ciblé possible (mon GO). Aucune écriture ici.")
else:
    print("  AUCUN : chaque entrée denylist garde une preuve DIMENSIONNELLE indépendante du type.")
    print("  → le fix corrige l'OUTIL (faux-FP futurs type SAK306) sans invalider la denylist actuelle.")
