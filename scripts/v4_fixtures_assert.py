#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Асерти нерегресії fixtures (builder v3), читаються з shadow fixtures.
СЕНТИНЕЛІ анти-забруднення: FE33826D & FM921 мусять лишатись ВІДСУТНІ (PERTE = v4 ховає) під full-primary
= доказ, що анти-FP тримається без cap. FN cap: FOE441DH/SB23723 мусять бути ПРИСУТНІ (відновлені).
FOE441D·kt106266 — RETIRÉ des FN-cap 2026-07-16 (verdict Andrij « не підходить » → FP fitment), devenu sentinelle
NÉGATIVE (neutralisé par denylist). Тріо Mégane (101654/FM834/FCS921) — на рівні роуту (overrides без змін)."""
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
    # FOE441D·kt106266 RETIRÉ des FN-cap 2026-07-16 : verdict Andrij direct « не підходить » (масляний фільтр).
    # Reclassé FP fitment (catégorie huile CORRECTE, inchangée) → devient sentinelle NÉGATIVE plus bas.
    ("FOE441DH", 106266, False, "FN cap відновлений"),
    # SB23723: виправлено 2026-07-15 — це pad Mégane (kt31536), а НЕ Transit (kt101110). Shadow підтверджує
    # V4-gain на kt31536 (v4_pair). Але продукт поза стоком live (quantityStock=0) → фантом (route.ts:126),
    # тож live-невидимий і НЕ є actionable FN. Тримаємо перевірку на правильному kType (shadow-рівень).
    ("SB23723", 31536, False, "FN cap: V4-gain shadow на kt31536 (поза стоком live)"),
]
ok = True
print("=== ASSERTIONS FIXTURES (shadow V3 vs V4) ===")
for sku, kt, want_absent, why in checks:
    is_perte = (sku, kt) in perte
    passed = is_perte if want_absent else not is_perte
    ok = ok and passed
    state = "ABSENT(perte)" if is_perte else "présent"
    print(f"  [{'OK ' if passed else 'FAIL'}] {sku} kt{kt} → {state} · attendu {'ABSENT' if want_absent else 'PRÉSENT'} ({why})")

# ── SENTINELLES NÉGATIVES ANDRIJ (12 FP confirmés « не підходить » 2026-07-14) : ABSENTS de V4-shown ──
# FOE441DH/SB23723 restent des FN-cap PRÉSENTS (assertions ci-dessus). FOE441D·kt106266 a été reclassé FP le
# 2026-07-16 (verdict Andrij direct) → il est désormais en sentinelle NÉGATIVE (bloc dédié plus bas), pas ici.
import re
_n = lambda s: re.sub(r"[^A-Z0-9]", "", str(s).upper())
shown = {}
for _l in open("audit_logs/v4_shadow_shown.jsonl"):
    if not _l.strip(): continue
    _d = json.loads(_l); shown.setdefault((_d["kType"], _d["slug"]), set()).update(_n(x) for x in _d.get("shown", []))
andrij = [
    ("31434", 101110, "filtres-air"), ("C36030", 31997, "filtres-air"), ("DCF463P", 26848, "filtre-d-habitacle"),
    ("GDB1982", 111920, "plaquettes-de-frein"), ("LP1920", 55508, "plaquettes-de-frein"),
    ("32263", 10442, "compresseur-de-climatisation"), ("19-171593", 16882, "amortisseur"),
    ("529052120", 10929, "composants-et-courroie-accessoire"), ("24.0112-0212.1", 33866, "disques-de-frein"),
    ("4324901", 10878, "joints-rotule-et-composants-associs"),
    ("5700237ASX", 59067, "bras-de-suspension-et-composants-associs"), ("5505644ASX", 10442, "composants-de-direction"),
]
# une denylist (T2-dur ∪ ANDRIJ, TOUTES partitions de date) neutralise ce que V4 ne cache pas
# (ex. LINKED sur-déclaré LP1920×55508, SB24008×10). Glob → capture 07-14, 07-15 et futures partitions.
import glob
denypairs = set()
for _f in sorted(glob.glob("docs/DENYLIST_*.csv")):
    try:
        for _r in open(_f).read().strip().split("\n")[1:]:
            _c = _r.split(","); denypairs.add((_n(_c[0]), int(_c[2])))
    except Exception: pass
print("=== SENTINELLES NÉGATIVES ANDRIJ (12 FP → neutralisés par V4 OU denylist) ===")
for sku, kt, slug in andrij:
    sh = shown.get((kt, slug))
    v4_shows = (sh is not None) and (_n(sku) in sh)
    covered = (_n(sku), kt) in denypairs
    passed = (not v4_shows) or covered
    if not v4_shows:               state = "absent de V4 ✓"
    elif covered:                  state = "V4 le montre → neutralisé par denylist ✓"
    else:                          state = "MONTRÉ par V4 ET hors denylist ⚠"
    ok = ok and passed
    print(f"  [{'OK ' if passed else 'FAIL'}] {sku} kt{kt} [{slug[:22]}] → {state}")

# ── SENTINELLES NÉGATIVES SB24008 (Doblo kt119852 + 9 récidive, 2026-07-15) ──
# Sur-déclaration du legacyArticleId Shafer (VALEO 872008) : plaquette arr. L102·H50·É19 déclarée sur des
# véhicules aux plaquettes LINKED bien plus grandes (T2-dur). V4-engine les MONTRE (gain), la denylist les
# neutralise → prod = ABSENT. Non-régression : un rebuild qui viderait la denylist (v4_shows ET hors denylist)
# FAIL. Si l'engine cesse de les montrer (not v4_shows) → OK aussi (double sécurité).
sb24008 = [(kt, "plaquettes-de-frein") for kt in
           (119852, 15965, 19354, 19413, 30942, 32870, 34931, 101110, 107941, 131250)]
print("=== SENTINELLES NÉGATIVES SB24008 (Doblo + 9 récidive → denylist) ===")
for kt, slug in sb24008:
    sh = shown.get((kt, slug))
    v4_shows = (sh is not None) and (_n("SB24008") in sh)
    covered = (_n("SB24008"), kt) in denypairs
    passed = (not v4_shows) or covered
    if not v4_shows:  state = "absent de V4 ✓"
    elif covered:     state = "V4 le montre → neutralisé par denylist ✓"
    else:             state = "MONTRÉ par V4 ET hors denylist ⚠"
    ok = ok and passed
    print(f"  [{'OK ' if passed else 'FAIL'}] SB24008 kt{kt} [{slug}] → {state}")

# ── SENTINELLES NÉGATIVES TRAFIC HORS-PANEL (verrou 818 FP, 2026-07-15) ──
# Échantillon des FP prouvés du grand test trafic (véhicules hors panel). V4 les cache DÉJÀ (PERTES) ; la
# denylist trafic (DENYLIST_TRAFIC_HORSPANEL, captée par le glob denypairs) verrouille. Doivent rester ABSENTS.
trafic = [("FE386", 33307, "filtres-carburant"), ("FM116", 19453, "filtres-carburant"),
          ("FM780", 713, "filtres-carburant"), ("SX839", 19844, "filtres-air"),
          ("FM181", 19444, "filtres-carburant"), ("SH154.13K", 122732, "roulement-de-roue-et-moyeu-de-roue"),
          ("SX49047", 129081, "filtres-air"), ("FM2", 17781, "filtres-carburant"),
          ("FE85DH", 19518, "filtres-carburant"), ("FC67", 32161, "filtres-carburant")]
print("=== SENTINELLES NÉGATIVES TRAFIC HORS-PANEL (verrou 818 FP) ===")
for sku, kt, slug in trafic:
    sh = shown.get((kt, slug))
    v4_shows = (sh is not None) and (_n(sku) in sh)
    covered = (_n(sku), kt) in denypairs
    passed = (not v4_shows) or covered
    if not v4_shows:  state = "absent de V4 ✓"
    elif covered:     state = "V4 le montre → neutralisé par denylist ✓"
    else:             state = "MONTRÉ par V4 ET hors denylist ⚠"
    ok = ok and passed
    print(f"  [{'OK ' if passed else 'FAIL'}] {sku} kt{kt} [{slug[:22]}] → {state}")

# ── SENTINELLE NÉGATIVE ANDRIJ 2026-07-16 : FOE441D·kt106266 (ex-FN-cap TP → FP fitment) ──
# Verdict Andrij DIRECT « не підходить » sur CETTE paire (масляний фільтр). V4-engine la MONTRE (linkage
# génuine, c'est pourquoi elle était FN-cap) → la denylist ANDRIJ 2026-07-16 la neutralise. La catégorie
# reste filtres-huiles (correcte). Non-régression : un rebuild qui viderait la denylist FAIL.
foe_fp = [("FOE441D", 106266, "filtres-huiles")]
print("=== SENTINELLE NÉGATIVE ANDRIJ 2026-07-16 (FOE441D reclassé FP) ===")
for sku, kt, slug in foe_fp:
    sh = shown.get((kt, slug))
    v4_shows = (sh is not None) and (_n(sku) in sh)
    covered = (_n(sku), kt) in denypairs
    passed = (not v4_shows) or covered
    if not v4_shows:  state = "absent de V4 ✓"
    elif covered:     state = "V4 le montre → neutralisé par denylist ✓"
    else:             state = "MONTRÉ par V4 ET hors denylist ⚠"
    ok = ok and passed
    print(f"  [{'OK ' if passed else 'FAIL'}] {sku} kt{kt} [{slug[:22]}] → {state}")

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
