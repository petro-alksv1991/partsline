#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""FINAL LEVERS — Workstream D : rapport de diff du re-build d'index V4.
Compare l'ancien lib/matching/sku-legacy-index.json (avant rebuild) au nouveau, écrit un .md :
SKU gagnés/perdus d'identité, dérive du nombre de jumeaux, couverture. Pérenne (tracké)."""
import json, sys
from pathlib import Path

def load(p):
    try: return json.loads(Path(p).read_text())
    except Exception: return {}

prev = load(sys.argv[1]); new = load(sys.argv[2]); out = sys.argv[3]
stock_source = sys.argv[4] if len(sys.argv) > 4 else "live"
date = sys.argv[5] if len(sys.argv) > 5 else "?"

pskus, nskus = prev.get("skus", {}), new.get("skus", {})
pset, nset = set(pskus), set(nskus)
gained = sorted(nset - pset)        # SKU nouvellement dotés d'identité pair-based
lost = sorted(pset - nset)          # SKU ayant PERDU leur identité (à surveiller)
jum_prev = sum(len(v) for v in pskus.values())
jum_new = sum(len(v) for v in nskus.values())
pmeta, nmeta = prev.get("meta", {}), new.get("meta", {})

def line(k):
    return f"{pmeta.get(k, '?')} → {nmeta.get(k, '?')}"

L = []
L.append(f"# Re-build index V4 — {date}\n")
L.append(f"Source stock : **{stock_source}**. resolutionVersion : **{line('resolutionVersion')}**. built : {line('built')}.\n")
L.append("## Dérive\n")
L.append("| métrique | avant | après | Δ |")
L.append("|---|--:|--:|--:|")
L.append(f"| SKU avec identité (skus) | {len(pset)} | {len(nset)} | {len(nset)-len(pset):+d} |")
L.append(f"| jumeaux totaux (legacyIds) | {jum_prev} | {jum_new} | {jum_new-jum_prev:+d} |")
L.append(f"| couverts (meta.covered) | {pmeta.get('covered','?')} | {nmeta.get('covered','?')} | — |")
L.append(f"| tolerant (meta.coveredTolerant) | {pmeta.get('coveredTolerant','?')} | {nmeta.get('coveredTolerant','?')} | — |")
L.append(f"| sans identité méca (noIdentityMechanical) | {pmeta.get('noIdentityMechanical','?')} | {nmeta.get('noIdentityMechanical','?')} | — |")
L.append(f"| own (meta.skusOwnCount) | {pmeta.get('skusOwnCount','?')} | {nmeta.get('skusOwnCount','?')} | — |\n")
L.append(f"## SKU gagnant une identité : {len(gained)}")
L.append("_(SKU auparavant en v3_fallback désormais résolus — la population fallback diminue.)_")
L.append("`" + ", ".join(gained[:40]) + ("`" + f" … (+{len(gained)-40})" if len(gained) > 40 else "`") if gained else "_aucun_")
L.append("")
L.append(f"## ⚠️ SKU PERDANT leur identité : {len(lost)}")
L.append("_(À surveiller : une perte peut indiquer un retrait catalogue TecDoc ou une régression du builder.)_")
L.append("`" + ", ".join(lost[:40]) + ("`" + f" … (+{len(lost)-40})" if len(lost) > 40 else "`") if lost else "_aucun_")
L.append("")
if stock_source.startswith("snapshot"):
    L.append("> ⚠️ **Rebuild DÉGRADÉ** : effectué depuis un snapshot de stock (pas d'accès DB live). L'index reflète le stock du snapshot, pas forcément la prod actuelle. Rafraîchir le snapshot ou rebuild avec accès DB pour un index à jour.\n")

Path(out).parent.mkdir(parents=True, exist_ok=True)
Path(out).write_text("\n".join(L))
print(f"rapport écrit → {out} · gained={len(gained)} lost={len(lost)} jumΔ={jum_new-jum_prev:+d}")
