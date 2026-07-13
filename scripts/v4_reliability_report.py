#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Rapport de FIABILITÉ du matching — baseline (prod actuel V3) OU re-test (après referenceTypeKey + Andrij).
Métrique = taux de confirmation par linkage TecDoc (proxy V4 pair-based) : de ce que V3 affiche, quelle part
est réellement liée au véhicule. PAS une accuracy certifiée (ça = Andrij) → borne de fiabilité, identique
avant/après. Lit audit_logs/v4_shadow_counts.jsonl + v4_shadow.jsonl."""
import json, sys
from collections import defaultdict, Counter
from pathlib import Path

tag = sys.argv[1] if len(sys.argv) > 1 else "baseline"
COUNTS_PATH = sys.argv[2] if len(sys.argv) > 2 else "audit_logs/v4_shadow_counts.jsonl"
DIFFS_PATH = sys.argv[3] if len(sys.argv) > 3 else "audit_logs/v4_shadow.jsonl"
counts = [json.loads(l) for l in open(COUNTS_PATH) if l.strip()]
diffs = [json.loads(l) for l in open(DIFFS_PATH) if l.strip() and '"dir"' in l]

# marque Shafer par sku (via titre du stock) → distingue pont Shafer vs collision OE (non-Shafer)
IS_SHAFER = {}
for l in Path("/tmp/allstock.tsv").read_text().strip().split("\n"):
    c = l.split("\t")
    if len(c) > 1:
        IS_SHAFER[c[1]] = "shafer" in (c[3].lower() if len(c) > 3 else "")

# ── agrégats globaux ──
V3 = sum(c["v3_shown"] for c in counts)          # total affichages V3 (prod actuel)
CONF = sum(c["confirmed"] for c in counts)        # affichages confirmés liés (∩ V4 linkage)
FP = sum(c["fp_candidate"] for c in counts)       # affichés mais NON confirmés = candidats FP
FN = sum(c["fn_candidate"] for c in counts)       # liés mais cachés = candidats FN
V4 = sum(c["v4_shown"] for c in counts)
combos = len(counts)
vehicles = len({c["kType"] for c in counts})
conf_rate = 100 * CONF / V3 if V3 else 0
fp_rate = 100 * FP / V3 if V3 else 0
fn_rate = 100 * FN / V4 if V4 else 0

# ── par catégorie ──
by_cat = defaultdict(lambda: {"v3": 0, "conf": 0, "fp": 0, "fn": 0})
for c in counts:
    d = by_cat[c["slug"]]
    d["v3"] += c["v3_shown"]; d["conf"] += c["confirmed"]; d["fp"] += c["fp_candidate"]; d["fn"] += c["fn_candidate"]

# ── FP candidats par canal V3 d'origine ──
fp_by_channel = Counter(x["v3reason"] for x in diffs if "PERTE" in x["dir"])

# ── anomalies de cardinalité (mono-fitment : filtres = 1/véhicule) ──
MONO = {"filtres-air", "filtres-huiles", "filtres-carburant", "filtre-d-habitacle"}
card = [c for c in counts if c["slug"] in MONO and c["v3_shown"] >= 4]
card_excess = sum(c["v3_shown"] - 1 for c in card)   # excès au-delà de 1 fitment attendu

L = [f"# Rapport de FIABILITÉ du matching — {tag} — {vehicles} véhicules × {len({c['slug'] for c in counts})} catégories\n",
     "**Métrique** : taux de confirmation par **linkage TecDoc direct** (proxy V4 pair-based). De ce que le "
     "site affiche **aujourd'hui (V3)**, quelle part est **réellement liée** au véhicule dans TecDoc. "
     "Ce n'est PAS une accuracy certifiée (seul Andrij tranche le vrai FP/FN) — c'est une **borne de fiabilité** "
     "mesurable et reproductible avant/après.\n",
     "## 1. Fiabilité globale (prod actuel)\n",
     f"- **Affichages V3 totaux** : {V3} (sur {combos} combos véhicule×catégorie)",
     f"- **Confirmés par linkage** (∩ linkage-strict) : {CONF} → **taux de confirmation = {conf_rate:.1f}%**",
     f"- **Candidats FAUX POSITIFS** (affichés mais non liés) : {FP} → **{fp_rate:.1f}% des affichages**",
     f"- **Candidats FAUX NÉGATIFS** (liés mais cachés) : {FN} → {fn_rate:.1f}% du set lié",
     f"\n➡ **Lecture** : ~{conf_rate:.0f}% de ce que le site montre est confirmé lié ; ~{fp_rate:.0f}% s'affiche "
     "par heuristique seule (candidat FP à confirmer). Ces % sont des **bornes** (le proxy linkage sous-estime "
     "les vrais Shafer non déclarés dans TecDoc → une partie des « FP » sont en réalité des Shafer génuins).\n",
     "## 2. Candidats FP par canal V3 d'origine\n", "| Canal | candidats FP | lecture |", "|---|---:|---|"]
CH = {"OE_BRAND": "OE partagé + gate → mécanisme le plus sujet aux FP",
      "LINKED_BRIDGE": "pont Shafer (large) → dépend de la qualité des équivalents",
      "LINKED": "lié direct (cas edge, ex. joint via agrégation moteur)",
      "IAM_XREF": "cross-réf IAM"}
for ch, n in fp_by_channel.most_common():
    L.append(f"| {ch} | {n} | {CH.get(ch,'')} |")

L.append("\n## 3. Anomalies de cardinalité (filtres = 1 fitment/véhicule)\n")
L.append(f"- **{len(card)} combos** (véhicule×filtre) affichent ≥4 unités là où une voiture n'en a **qu'1** "
         f"→ **{card_excess} affichages en excès** = FP quasi-certains (largeur Shafer/OE). C'est le signal "
         "de FP le plus indiscutable (cardinalité physique).")

L.append("\n## 4. Fiabilité par catégorie (taux de confirmation, tri croissant = moins fiable d'abord)\n")
L.append("| Catégorie | V3 affichés | confirmés | taux conf. | candidats FP | candidats FN |")
L.append("|---|---:|---:|---:|---:|---:|")
rows = [(s, d) for s, d in by_cat.items() if d["v3"] >= 10]
for s, d in sorted(rows, key=lambda x: (x[1]["conf"] / x[1]["v3"]) if x[1]["v3"] else 1):
    r = 100 * d["conf"] / d["v3"] if d["v3"] else 0
    L.append(f"| {s} | {d['v3']} | {d['conf']} | {r:.0f}% | {d['fp']} | {d['fn']} |")

# ── split Shafer (pont) vs non-Shafer (collision OE) des candidats FP, par catégorie ──
fp_split = defaultdict(lambda: {"shafer": 0, "nonshafer": 0})
for x in diffs:
    if "PERTE" not in x["dir"]:
        continue
    d = fp_split[x["slug"]]
    d["shafer" if IS_SHAFER.get(x["sku"], False) else "nonshafer"] += 1
tot_sh = sum(d["shafer"] for d in fp_split.values())
tot_ns = sum(d["nonshafer"] for d in fp_split.values())

L.append("\n## 5. Candidats FP par catégorie — split PONT SHAFER vs COLLISION OE (non-Shafer)\n")
L.append(f"Total : **{tot_sh} Shafer** (pont — peut être génuin, dépend de la qualité des équivalents / "
         f"`referenceTypeKey`) vs **{tot_ns} non-Shafer** (marque dans TecDoc mais non liée = collision OE "
         "plus franche, ciblée par le gate OE_BRAND / V4). Tri par volume de FP.\n")
L.append("| Catégorie | FP total | Shafer (pont) | non-Shafer (collision OE) | dominante |")
L.append("|---|---:|---:|---:|---|")
for s, d in sorted(fp_split.items(), key=lambda x: -(x[1]["shafer"] + x[1]["nonshafer"])):
    tot = d["shafer"] + d["nonshafer"]
    if tot < 5:
        continue
    dom = "PONT" if d["shafer"] > d["nonshafer"] * 1.5 else ("OE" if d["nonshafer"] > d["shafer"] * 1.5 else "mixte")
    L.append(f"| {s} | {tot} | {d['shafer']} | {d['nonshafer']} | {dom} |")
L.append("\n**Lecture** : catégories **PONT** = les Shafer sur-affichent → gain attendu de `referenceTypeKey` "
         "+ qualité fichier Shafer. Catégories **OE** = collision OE-partagé → gain attendu du gate OE / V4. "
         "**mixte** = les deux mécanismes contribuent.\n")

L.append("\n## 6. Note méthodo (pour le re-test après referenceTypeKey + Andrij)\n")
L.append("- Le **même script** rejoué après (a) activation `referenceTypeKey` (resserre le pont Shafer) et "
         "(b) verdicts Andrij (figés en overrides) donnera le **delta de fiabilité** exact.")
L.append("- Attendu : taux de confirmation ↑, candidats FP ↓ (surtout canal PONT), excès de cardinalité ↓.")
L.append("- Les verdicts Andrij calibrent le proxy : ils disent quelle fraction des « candidats FP » étaient "
         "de vrais FP (V4/pont avait raison) vs des Shafer génuins non déclarés (à couvrir en allowlist).")

out = f"docs/V4_RELIABILITY_{tag}.md"
Path(out).write_text("\n".join(L), encoding="utf-8")

# JSON comparable (globaux + par catégorie) pour le diff before/after incontestable
mj = {
    "tag": tag, "vehicules": vehicles, "combos": combos,
    "global": {"v3_shown": V3, "confirmed": CONF, "conf_rate": round(conf_rate, 2),
               "fp_candidate": FP, "fp_rate": round(fp_rate, 2), "fn_candidate": FN,
               "fp_shafer": tot_sh, "fp_nonshafer": tot_ns, "cardinality_excess": card_excess},
    "by_category": {s: {"v3": d["v3"], "conf": d["conf"], "conf_rate": round(100 * d["conf"] / d["v3"], 1) if d["v3"] else 0,
                        "fp": d["fp"], "fn": d["fn"]} for s, d in by_cat.items()},
}
Path(f"docs/V4_RELIABILITY_{tag}.json").write_text(json.dumps(mj, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"→ {out} + docs/V4_RELIABILITY_{tag}.json")
print(f"taux confirmation={conf_rate:.1f}% · FP-candidats={fp_rate:.1f}% · FN-candidats={FN} · cardinalité-excès={card_excess} · {vehicles} véh {combos} combos")
