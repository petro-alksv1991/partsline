#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Перемикання V4 — allowlist STATU QUO: IND + TP (сіра зона) лишаються ВИДИМИМИ (compatible override),
щоб активація MATCHING_V4 їх не сховала (нуль FN). → docs/ALLOWLIST_STATUQUO_2026-07-14.csv.
Не чіпає ні denylist (FP_PROUVÉ), ні FM834. READ-ONLY (читає phase4.jsonl). preuve=STATUQUO."""
import json, csv, re
from pathlib import Path

rows = [json.loads(l) for l in Path("audit_logs/triage/phase4.jsonl").read_text().strip().split("\n") if l.strip()]
KNAME = {}
for ln in Path("docs/V4_ECHANTILLON_ANDRIJ_v2.md").read_text(encoding="utf-8").splitlines():
    m = re.search(r"\*\*(\w[\w.]*)\*\* (.+?) \(kt(\d+)\)", ln)
    if m: KNAME[int(m.group(3))] = f"{m.group(2)} [{m.group(1)}]"

def marque(r):
    if r.get("shafer"): return "Shafer"
    ident = r.get("identity", "")
    m = re.match(r"^([A-Za-zÀ-ÿ&.\- ]+?)\s+\S*\d", ident)   # марка = альфа-слова перед першим цифровим токеном
    return (m.group(1).strip() if m else ident.split(" ")[0]) or "?"

statuquo = [r for r in rows if r["verdict"] in ("INDÉCIDABLE", "TP_PROBABLE")]
DATE = "2026-07-14"
# ПРАВИЛО (рішення користувача 2026-07-14), ієрархія: людина > авто-FP > невизначене. Виключені з allowlist:
#   (a) будь-яка пара, вже incompatible у проді; (b) будь-який SKU з людським вердиктом FP (навіть без override);
#   (c) будь-який SKU, стверджений «відсутнім» у v4:regression (анти-забруднення сентинель — V4 ховає його своєю логікою).
excl_prod = {}
pf = Path("audit_logs/triage/prod_incompatible.json")
if pf.exists():
    for x in json.loads(pf.read_text()):
        excl_prod[(x["ref"], x["ktype"])] = x["note"]
# (b)+(c): SKU виключені за людським вердиктом / сентинеллю регресії «absent» (v4_fixtures_assert.py)
EXCL_SKU = {"FE33826D": "verdict humain FP (Mégane) + sentinelle régression « absent »",
            "FM921": "sentinelle anti-pollution régression « absent »"}
out = Path("docs/ALLOWLIST_STATUQUO_2026-07-14.csv")
annex = Path("docs/ALLOWLIST_EXCLUSIONS_2026-07-14.csv")
seen = set(); excluded = []
with out.open("w", encoding="utf-8", newline="") as f:
    w = csv.writer(f); w.writerow(["ref", "marque", "ktype", "vehicule", "categorie", "canal", "preuve", "raison_brute", "date"])
    for r in sorted(statuquo, key=lambda x: (x["slug"], x["sku"], x["kType"])):
        key = (r["sku"], r["kType"])
        if key in seen: continue
        seen.add(key)
        if key in excl_prod:                          # (a) вже incompatible прод → ВИКЛЮЧЕНО (лишається denylist)
            excluded.append((r, "(a) déjà incompatible prod — reste denylisté", excl_prod[key])); continue
        if r["sku"] in EXCL_SKU:                       # (b/c) людський-FP / сентинель регресії → ВИКЛЮЧЕНО (V4 ховає, БЕЗ override)
            excluded.append((r, f"(b/c) {EXCL_SKU[r['sku']]} — V4 le cache par sa logique, pas d'override", "")); continue
        raison = f"zone grise {r['verdict']} — statu quo visible d'ici verdict Andrij"
        w.writerow([r["sku"], marque(r), r["kType"], KNAME.get(r["kType"], f"kt{r['kType']}"),
                    r["slug"], r.get("channel", ""), "STATUQUO", raison, DATE])
with annex.open("w", encoding="utf-8", newline="") as f:
    w = csv.writer(f); w.writerow(["ref", "marque", "ktype", "vehicule", "categorie", "verdict_triage", "raison_exclusion", "override_prod_existant", "date"])
    for r, reason, note in excluded:
        w.writerow([r["sku"], marque(r), r["kType"], KNAME.get(r["kType"], f"kt{r['kType']}"), r["slug"], r["verdict"], reason, note, DATE])
print(f"EXCLUSIONS : {len(excluded)} paire(s) → docs/ALLOWLIST_EXCLUSIONS_2026-07-14.csv")
for r, reason, note in excluded: print(f"  {r['sku']}·kt{r['kType']} [{r['slug']}] {r['verdict']} — {reason[:55]}")
print(f"docs/ALLOWLIST_STATUQUO_2026-07-14.csv écrit")
print(f"  occurrences IND+TP = {len(statuquo)}  ·  paires (sku,kType) uniques = {len(seen)}  ·  SKU uniques = {len({k[0] for k in seen})}")
ind = sum(1 for r in statuquo if r['verdict']=='INDÉCIDABLE'); tp = len(statuquo)-ind
print(f"  dont IND={ind} · TP={tp}")
# локальна перевірка анти-колізії з denylist (пара не може бути в обох)
deny = set()
for _r in Path("docs/DENYLIST_T2DUR_2026-07-14.csv").read_text().strip().split("\n")[1:] + Path("docs/DENYLIST_ANDRIJ_2026-07-14.csv").read_text().strip().split("\n")[1:]:
    c = _r.split(","); deny.add((c[0], int(c[2])))
collide = [k for k in seen if k in deny]
print(f"  collisions avec denylist (attendu 0) : {len(collide)}" + (f" → {collide[:10]}" if collide else " ✓"))
