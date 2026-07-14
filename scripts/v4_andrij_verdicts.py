#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""GO1: наземні істини Andrij (12 FP) → docs/ANDRIJ_VERDICTS_2026-07-14.csv.
GO3: перетин з нашими лотами (phase4.jsonl) + docs/DENYLIST_ANDRIJ_2026-07-14.csv (preuve=ANDRIJ,
схема T2-dur, НЕ злита з T2-dur). READ-ONLY. Вердикт Andrij 2026-07-14: пункти 1-12 = «не підходить»."""
import json, csv
from pathlib import Path

# 12 істин: (item, ref, марка, ktype, номер, авто, категорія)
QA = [
    (1,  "31434",          "FEBI",      101110, "DG503JB", "FORD TRANSIT V363 (2.2 TDCi)",          "filtres-air"),
    (2,  "C36030",         "MANN",      31997,  "BD577NW", "CITROËN C5 III RD (2.0 HDi 140)",       "filtres-air"),
    (3,  "DCF463P",        "DENSO",     26848,  "AD591BQ", "AUDI A4 B8 8K2 (2.0 TDI)",              "filtre-d-habitacle"),
    (4,  "GDB1982",        "TRW",       111920, "",        "PEUGEOT (1.6 BlueHDi 100)",             "plaquettes-de-frein"),
    (5,  "LP1920",         "DELPHI",    55508,  "",        "VW (1.6 TDI)",                          "plaquettes-de-frein"),
    (6,  "32263",          "NRF",       10442,  "",        "AUDI Q7 (3.0 TDI quattro)",             "compresseur-de-climatisation"),
    (7,  "19-171593",      "BILSTEIN",  16882,  "",        "AUDI (2.5 TDI)",                        "amortisseur"),
    (8,  "529052120",      "INA",       10929,  "DG341TH", "VW TIGUAN 5N (1.4 TSI)",                "composants-et-courroie-accessoire"),
    (9,  "24.0112-0212.1", "ATE",       33866,  "",        "PEUGEOT (1.6 HDi)",                     "disques-de-frein"),
    (10, "4324901",        "LEMFÖRDER", 10878,  "BV776KW", "CITROËN DS5 (1.6 THP 200)",             "joints-rotule-et-composants-associs"),
    (11, "5700237ASX",     "STELLOX",   59067,  "DY581ZT", "VW GOLF VII (1.6 TDI)",                 "bras-de-suspension-et-composants-associs"),
    (12, "5505644ASX",     "STELLOX",   10442,  "",        "AUDI Q7 (3.0 TDI quattro)",             "composants-de-direction"),
]
DATE = "2026-07-14"
lots = {}
for r in (json.loads(l) for l in Path("audit_logs/triage/phase4.jsonl").read_text().strip().split("\n") if l.strip()):
    proof = "T2_DUR" if r["T2"].startswith("MISMATCH") else ("CARD" if r["verdict"] == "FP_PROUVÉ" else None)
    lots[(r["sku"], r["kType"])] = (r["verdict"], r.get("channel"), proof)

# ── GO1: verdicts CSV ──
with Path("docs/ANDRIJ_VERDICTS_2026-07-14.csv").open("w", encoding="utf-8", newline="") as f:
    w = csv.writer(f); w.writerow(["ref", "marque", "ktype", "plaque", "vehicule", "categorie", "verdict", "source", "date"])
    for it, ref, mk, kt, pl, veh, cat in QA:
        w.writerow([ref, mk, kt, pl, veh, cat, "FP", "ANDRIJ", DATE])
print(f"GO1 → docs/ANDRIJ_VERDICTS_2026-07-14.csv ({len(QA)} vérités FP)")

# ── GO3: перетин + denylist ANDRIJ ──
def label(v, proof):
    if v == "FP_PROUVÉ" and proof == "T2_DUR": return "déjà FP_PROUVÉ (T2-dur)"
    if v == "FP_PROUVÉ" and proof == "CARD":   return "était cardinalité-seule chez nous → Andrij durcit soft→hard"
    if v in ("INDÉCIDABLE", "TP_PROBABLE"):     return f"reclassé depuis {v}"
    return "hors panel 740"

print("\n=== CROISEMENT avec nos lots ===")
reclass = 0; hits = 0; in_t2dur = 0; card_confirm = 0
for it, ref, mk, kt, pl, veh, cat in QA:
    v, ch, proof = lots.get((ref, kt), (None, None, None))
    if v: hits += 1
    if v in ("INDÉCIDABLE", "TP_PROBABLE"): reclass += 1
    if v == "FP_PROUVÉ" and proof == "T2_DUR": in_t2dur += 1
    if v == "FP_PROUVÉ" and proof == "CARD": card_confirm += 1
    print(f"  {it:2}. {ref:16} kt{kt:<7} → {v or 'hors-panel-740':13} {('['+proof+']') if proof else ''}")
print(f"\n  hits {hits}/12 · reclass IND/TP→FP : {reclass} · déjà T2-dur : {in_t2dur} · cardinalité confirmée par Andrij : {card_confirm} · hors-panel : {12-hits}")

with Path("docs/DENYLIST_ANDRIJ_2026-07-14.csv").open("w", encoding="utf-8", newline="") as f:
    w = csv.writer(f); w.writerow(["ref", "marque", "ktype", "vehicule", "categorie", "canal", "preuve", "raison_brute", "date"])
    for it, ref, mk, kt, pl, veh, cat in QA:
        v, ch, proof = lots.get((ref, kt), (None, None, None))
        canal = ch or ("hors-panel" if v is None else "")
        w.writerow([ref, mk, kt, veh, cat, canal, "ANDRIJ", f"не підходить — QA item {it} ({label(v, proof)})", DATE])
print(f"\nGO3 → docs/DENYLIST_ANDRIJ_2026-07-14.csv ({len(QA)} FP confirmés Andrij, preuve=ANDRIJ, séparé de T2-dur)")
print(f"  net-new vs T2-dur = {12-in_t2dur} (dont {card_confirm} cardinalité durcies + {12-hits} hors-panel) ; overlap T2-dur = {in_t2dur}. Chiffres v3 inchangés (0 reclass).")
