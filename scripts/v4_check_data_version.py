#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Щотижнева перевірка (READ-ONLY, БЕЗ БД): (1) версія даних TecDoc (getVersion) vs baseline →
сигнал «rebuild required» при зміні supplierDataVersion ; (2) покриття індексу V4 (covered/skuCount).
Креденшели: env (CI-secrets) або .env (локально). Маркери для CI у stdout : REBUILD_REQUIRED / COVERAGE_FAIL.
Exit : 0 = OK+версія та сама ; 20 = версія ЗМІНИЛАСЬ (rebuild) ; 1 = покриття нижче порогу.
Usage : python3 scripts/v4_check_data_version.py"""
import json, ssl, sys, urllib.request
from pathlib import Path

# ── креденшели : env спершу (CI), потім .env (локально) ──
import os
if not os.environ.get("TECDOC_API_KEY") and Path(".env").exists():
    for ln in Path(".env").read_text().splitlines():
        ln = ln.strip()
        if "=" in ln and not ln.startswith("#"):
            k, v = ln.split("=", 1); os.environ.setdefault(k, v.strip().strip('"').strip("'"))
KEY = os.environ.get("TECDOC_API_KEY", ""); PROV = os.environ.get("TECDOC_PROVIDER_ID", "")
BASE = os.environ.get("TECDOC_BASE_URL", "https://webservice.tecalliance.services/pegasus-3-0").rstrip("/")
EP = BASE + "/services/TecdocToCatDLB.jsonEndpoint"
CTX = ssl.create_default_context()
try:
    import certifi; CTX.load_verify_locations(certifi.where())
except Exception:
    CTX.check_hostname = False; CTX.verify_mode = ssl.CERT_NONE

BASELINE_F = Path("docs/tecdoc_data_version_baseline.txt")
COVER_MIN = 4500
rc = 0

# ── (1) версія даних ──
def get_version():
    if not KEY or not PROV: return None
    body = {"getVersion": {"provider": int(PROV)}}
    r = urllib.request.Request(EP, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "X-Api-Key": KEY})
    j = json.loads(urllib.request.urlopen(r, context=CTX, timeout=30).read())
    sup, ref = j.get("supplierDataVersion", ""), j.get("referenceDataVersion", "")
    return f"{sup}|r{ref}" if sup else None

print("═══ CHECK HEBDO — version données TecDoc + couverture V4 ═══")
try:
    cur = get_version()
    base = BASELINE_F.read_text().strip() if BASELINE_F.exists() else ""
    if cur is None:
        print("  [WARN] getVersion indisponible (créds absents ?) — check version ignoré")
    elif cur != base:
        print(f"  [CHANGED] supplierDataVersion : baseline='{base}' → actuel='{cur}'  → REBUILD_REQUIRED")
        print("REBUILD_REQUIRED")
        rc = 20
    else:
        print(f"  [OK ] version données inchangée ({cur})")
except Exception as e:
    print(f"  [WARN] check version échoué : {str(e)[:80]}")

# ── (2) couverture index V4 (statique, depuis l'index committé) ──
try:
    idx = json.loads(Path("lib/matching/sku-legacy-index.json").read_text())
    m = idx.get("meta", {})
    covered, total = m.get("covered", 0), m.get("skuCount", 0)
    pct = 100 * covered / total if total else 0
    if covered < COVER_MIN:
        print(f"  [FAIL] couverture V4 = {covered}/{total} ({pct:.1f}%) < seuil {COVER_MIN}  → COVERAGE_FAIL")
        print("COVERAGE_FAIL"); rc = rc or 1
    else:
        print(f"  [OK ] couverture V4 = {covered}/{total} ({pct:.1f}%) ≥ {COVER_MIN}")
except Exception as e:
    print(f"  [FAIL] lecture index échouée : {str(e)[:80]}"); print("COVERAGE_FAIL"); rc = rc or 1

sys.exit(rc)
