#!/usr/bin/env python3
"""
SHAFER INGEST — pipeline d'ingestion du fichier fournisseur Shafer (applications + OE + EAN + dimensions).

Le fichier est ATTENDU (demandé via Andrij, cf. session 2026-07-23) mais son format exact est inconnu →
ce script est un scaffold PRÊT-À-BRANCHER : auto-détection de colonnes par mots-clés d'en-tête,
surchargable par --map, sortie canonique stable consommée par les étapes aval.

Entrée  : CSV (;, , ou tab auto-détecté) — XLSX accepté si openpyxl est installé.
Sorties (dans --out, défaut scripts/data/shafer_ingest/) :
  shafer_supplier_canonical.json  { refNorm: { ref, ean, oes[], dims{axle,disc,l,w,h}, applications[] } }
  SHAFER_INGEST_REPORT.md         couverture + croisement avec les données embarquées du repo :
                                    - shafer-cross.json  (réfs déjà pontées / nouvelles)
                                    - sku-legacy-index.json (canal tolerant / noIdentity)
Étapes AVAL (hors de ce script, câblées quand le fichier réel arrive) :
  dims        → seed ArticleCriteriaCache / source locale T2 (règle les 672 plaquettes fail-open)
  oes + ean   → upgrade d'identité dans scripts/v4_build_index.py (nouvelles résolutions own/tolerant)
  applications→ résolution kType (getLinkageTargets) → conversion des proxies S1b en liens prouvés
GARDE SENTINELLE : ce script ne touche JAMAIS overrides/denylists (doctrine FE33826D — un verdict
humain prime) ; il PRODUIT des artefacts, il n'APPLIQUE rien.

Usage :
  python3 scripts/shafer_ingest.py chemin/vers/fichier_shafer.csv [--out DIR] [--map ref=Réf --map ean=EAN13]
  python3 scripts/shafer_ingest.py --selftest        # fixture embarquée, aucune entrée requise
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent

# ── Normalisation IDENTIQUE à lib/matching/normalizeRef.ts (majuscule + alphanumérique) ──
def norm_ref(s: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", (s or "").upper())

# ── Auto-détection de colonnes : rôle → mots-clés d'en-tête (insensibles casse/accents) ──
ROLE_KEYWORDS = {
    "ref": ["ref", "article", "sku", "numero", "number", "част", "артикул"],
    "ean": ["ean", "barcode", "gtin", "штрих"],
    "oes": ["oe", "oem", "original", "cross"],
    "applications": ["application", "vehicle", "vehicule", "fitment", "car", "авто", "застосув"],
    "axle": ["essieu", "axle", "cote", "side", "вісь"],
    "disc": ["diametre", "diameter", "disc", "діаметр"],
    "l": ["longueur", "length", "довжин"],
    "w": ["largeur", "width", "ширин"],
    "h": ["hauteur", "height", "epaisseur", "thickness", "висот", "товщин"],
}

def deaccent(s: str) -> str:
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")

def detect_columns(headers: list[str], overrides: dict[str, str]) -> dict[str, int]:
    """role → index de colonne. overrides (--map role=Header) prime sur l'auto-détection."""
    cols: dict[str, int] = {}
    lower = [deaccent(h).lower().strip() for h in headers]
    for role, header in overrides.items():
        want = deaccent(header).lower().strip()
        if want not in lower:
            sys.exit(f"--map {role}={header}: colonne absente. En-têtes: {headers}")
        cols[role] = lower.index(want)
    for role, kws in ROLE_KEYWORDS.items():
        if role in cols:
            continue
        for i, h in enumerate(lower):
            if i in cols.values():
                continue
            if any(kw in h for kw in kws):
                cols[role] = i
                break
    return cols

def parse_num(v: str) -> float | None:
    m = re.search(r"\d+(?:[.,]\d+)?", v or "")
    return float(m.group(0).replace(",", ".")) if m else None

def parse_axle(v: str) -> str | None:
    s = (v or "").lower()
    if any(t in s for t in ("arri", "rear", "задн")):
        return "AR"
    if any(t in s for t in ("avant", "front", "перед")):
        return "AV"
    return None

def read_rows(path: Path) -> tuple[list[str], list[list[str]]]:
    if path.suffix.lower() in (".xlsx", ".xlsm", ".xls"):
        try:
            import openpyxl  # optionnel
        except ImportError:
            sys.exit("Fichier Excel fourni mais openpyxl absent — exporter en CSV ou `pip install openpyxl`.")
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        ws = wb.active
        rows = [[("" if c is None else str(c)) for c in r] for r in ws.iter_rows(values_only=True)]
        return rows[0], rows[1:]
    text = path.read_text(encoding="utf-8-sig", errors="replace")
    dialect = csv.Sniffer().sniff(text[:4096], delimiters=";,\t")
    rows = list(csv.reader(io.StringIO(text), dialect))
    return rows[0], rows[1:]

def ingest(headers: list[str], rows: list[list[str]], overrides: dict[str, str]) -> tuple[dict, list[str]]:
    cols = detect_columns(headers, overrides)
    if "ref" not in cols:
        sys.exit(f"Colonne réf introuvable (en-têtes: {headers}). Utiliser --map ref=<Header>.")
    warnings: list[str] = []
    for role in ("oes", "applications", "l", "w", "h", "disc"):
        if role not in cols:
            warnings.append(f"colonne '{role}' non détectée — champ absent du canonique")
    out: dict[str, dict] = {}
    get = lambda row, role: (row[cols[role]] if role in cols and cols[role] < len(row) else "")
    for row in rows:
        raw_ref = get(row, "ref").strip()
        rn = norm_ref(raw_ref)
        if not rn:
            continue
        entry = out.setdefault(rn, {"ref": raw_ref, "ean": None, "oes": [], "dims": {"axle": None, "disc": None, "l": None, "w": None, "h": None}, "applications": []})
        ean = re.sub(r"\D", "", get(row, "ean"))
        if len(ean) in (8, 12, 13, 14):
            entry["ean"] = ean
        for oe in re.split(r"[,;\n/|]+", get(row, "oes")):
            oe_n = norm_ref(oe)
            if len(oe_n) >= 5 and oe_n not in entry["oes"]:
                entry["oes"].append(oe_n)
        app = get(row, "applications").strip()
        if app and app not in entry["applications"]:
            entry["applications"].append(app)
        d = entry["dims"]
        d["axle"] = d["axle"] or parse_axle(get(row, "axle"))
        for k in ("disc", "l", "w", "h"):
            if d[k] is None:
                d[k] = parse_num(get(row, k))
    return out, warnings

def cross_check(canonical: dict) -> dict:
    """Croisement avec les données embarquées du repo (lecture seule)."""
    stats = {"total": len(canonical)}
    try:
        cross = json.loads((REPO / "lib/matching/shafer-cross.json").read_text())
        known = set(cross.keys())
        stats["deja_dans_pont"] = sum(1 for r in canonical if r in known)
        stats["nouvelles_refs_pont"] = stats["total"] - stats["deja_dans_pont"]
        stats["pont_total_actuel"] = len(known)
    except OSError:
        stats["pont"] = "shafer-cross.json illisible"
    try:
        idx = json.loads((REPO / "lib/matching/sku-legacy-index.json").read_text())
        tol = set(idx.get("skusTolerant", {}).keys())
        noid = set(idx.get("noIdentity", {}).keys())
        stats["stock_canal_tolerant_couvert"] = sum(1 for r in canonical if r in tol)
        stats["stock_sans_identite_couvert"] = sum(1 for r in canonical if r in noid)
    except OSError:
        stats["index"] = "sku-legacy-index.json illisible"
    with_dims = sum(1 for v in canonical.values() if v["dims"]["disc"] is not None or sum(x is not None for x in (v["dims"]["l"], v["dims"]["w"], v["dims"]["h"])) >= 2)
    stats["refs_avec_dims_T2_exploitables"] = with_dims  # règle `usable` de t2-gate.ts
    stats["refs_avec_oes"] = sum(1 for v in canonical.values() if v["oes"])
    stats["refs_avec_ean"] = sum(1 for v in canonical.values() if v["ean"])
    stats["refs_avec_applications"] = sum(1 for v in canonical.values() if v["applications"])
    return stats

def write_outputs(canonical: dict, stats: dict, warnings: list[str], out_dir: Path, source: str) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "shafer_supplier_canonical.json").write_text(json.dumps(canonical, ensure_ascii=False, indent=1, sort_keys=True))
    lines = [
        "# SHAFER INGEST — rapport", "",
        f"Source : `{source}`", "",
        "## Couverture",
        *[f"- {k} : {v}" for k, v in stats.items()],
        "",
        "## Avertissements",
        *([f"- {w}" for w in warnings] or ["- aucun"]),
        "",
        "## Étapes aval (à câbler avec le fichier réel)",
        "1. dims → seed `ArticleCriteriaCache` / source locale T2 (plaquettes fail-open)",
        "2. oes+ean → `scripts/v4_build_index.py` (upgrade identité own/tolerant)",
        "3. applications → résolution kType (`getLinkageTargets`) → liens prouvés S1b",
        "",
        "GARDE SENTINELLE : aucun override/denylist modifié par ce pipeline.",
    ]
    (out_dir / "SHAFER_INGEST_REPORT.md").write_text("\n".join(lines))

FIXTURE = """Réf Shafer;EAN13;Numéros OE;Application véhicule;Côté essieu;Diamètre disque (mm);Longueur (mm);Largeur (mm);Épaisseur (mm)
SB23746;4820000000017;34116761252, 34 11 6 777 772;BMW 3 (E90) 320d;Avant;;156,4;63,9;20,3
SB23746;4820000000017;34116761280;BMW 3 (E91) 318i;Avant;;156,4;63,9;20,3
SM5513PRO;4820000000024;06H115403C/06D115562;AUDI A4 (B8) 2.0 TFSI;;;;;
SD10101;;;RENAULT MEGANE III 1.5 dCi;Arrière;260;;;
REF SANS RIEN;;;;;;;;
"""

def selftest() -> None:
    rows = list(csv.reader(io.StringIO(FIXTURE), delimiter=";"))
    canonical, warnings = ingest(rows[0], rows[1:], {})
    assert "SB23746" in canonical, "réf freinage absente"
    sb = canonical["SB23746"]
    assert sb["ean"] == "4820000000017"
    assert sb["dims"]["l"] == 156.4 and sb["dims"]["axle"] == "AV", sb["dims"]
    assert "34116761252" in sb["oes"] and "34116777772" in sb["oes"], sb["oes"]  # OE avec espaces normalisée
    assert len(sb["applications"]) == 2
    sm = canonical["SM5513PRO"]
    assert "06H115403C" in sm["oes"] and "06D115562" in sm["oes"]  # split sur « / »
    assert canonical["SD10101"]["dims"]["disc"] == 260 and canonical["SD10101"]["dims"]["axle"] == "AR"
    assert "REFSANSRIEN" in canonical  # réf gardée même vide (visible au rapport)
    stats = cross_check(canonical)
    assert stats["refs_avec_dims_T2_exploitables"] == 2, stats  # SB23746 (l,w,h) + SD10101 (disc)
    assert stats.get("deja_dans_pont", 0) >= 1, stats           # SM5513PRO est une clé réelle du pont
    print("selftest OK —", json.dumps(stats, ensure_ascii=False))

def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("input", nargs="?", help="fichier fournisseur (CSV ; XLSX si openpyxl)")
    ap.add_argument("--out", default=str(REPO / "scripts/data/shafer_ingest"), help="répertoire de sortie")
    ap.add_argument("--map", action="append", default=[], metavar="role=Header", help=f"mapping manuel colonne ({'/'.join(ROLE_KEYWORDS)})")
    ap.add_argument("--selftest", action="store_true", help="fixture embarquée (CI)")
    args = ap.parse_args()
    if args.selftest:
        selftest()
        return
    if not args.input:
        ap.error("fichier d'entrée requis (ou --selftest)")
    overrides = dict(m.split("=", 1) for m in args.map)
    headers, rows = read_rows(Path(args.input))
    canonical, warnings = ingest(headers, rows, overrides)
    stats = cross_check(canonical)
    write_outputs(canonical, stats, warnings, Path(args.out), args.input)
    print(json.dumps(stats, ensure_ascii=False, indent=1))
    print(f"→ {args.out}/shafer_supplier_canonical.json + SHAFER_INGEST_REPORT.md")

if __name__ == "__main__":
    main()
