#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""LIVE-зонд після перемикання (READ-ONLY, через розгорнутий застосунок — ЖОДНОГО прямого з'єднання з БД).
Опитує partsline.net /api/category/products?slug=&ktype= (який застосовує override-фільтр route.ts)
і перевіряє реальний стан: 12 FP Andrij ВІДСУТНІ · FN-cap ПРИСУТНІ · вибірка statu-quo ПРИСУТНЯ ·
FE33826D/FM921 ВІДСУТНІ. PASS/FAIL по кожному пункту. Запускати ПІСЛЯ `MATCHING_V4=on` + редеплою DO.
Використання: python3 scripts/v4_live_sonde.py [--base https://partsline.net]"""
import sys, json, re, csv, random, ssl, urllib.request, urllib.parse
from pathlib import Path

BASE = "https://partsline.net"
_REF_ARG = None
for i, a in enumerate(sys.argv):
    if a == "--base" and i + 1 < len(sys.argv): BASE = sys.argv[i + 1].rstrip("/")
    if a == "--ref" and i + 1 < len(sys.argv): _REF_ARG = sys.argv[i + 1]   # référence statu-quo (CI = copie trackée)
_n = lambda s: re.sub(r"[^a-z0-9]", "", str(s or "").lower())
try:  # macOS: Python.framework не використовує системний keychain → CA через certifi, якщо є
    import certifi; CTX = ssl.create_default_context(cafile=certifi.where())
except Exception:
    CTX = ssl.create_default_context(); CTX.check_hostname = False; CTX.verify_mode = ssl.CERT_NONE

def products(slug, kt):
    url = f"{BASE}/api/category/products?slug={urllib.parse.quote(slug)}&ktype={kt}"
    try:
        with urllib.request.urlopen(url, timeout=45, context=CTX) as r:
            d = json.loads(r.read().decode(), strict=False)
        return d.get("products", []), None
    except Exception as e:
        return None, str(e)[:60]

def present(prods, ref):
    r = _n(ref)
    return any(r == _n(p.get("code")) or r == _n(p.get("sku")) or r in _n(p.get("title")) for p in prods)

# ── контрольні набори ──
def load_csv(path, cols):
    try: return [tuple(row[c] for c in cols) for row in csv.DictReader(Path(path).read_text().splitlines())]
    except Exception: return []

fp12 = [(r[0], int(r[2]), r[5]) for r in load_csv("docs/ANDRIJ_VERDICTS_2026-07-14.csv", ["ref", "marque", "ktype", "plaque", "vehicule", "categorie", "verdict", "source", "date"])]
# FN-cap відновлені V4, У СТОКУ й видимі live. SB23723 прибрано: коректний V4-gain (kt31536, не kt101110!),
# але поза стоком (quantityStock=0) → фантом, відфільтрований route.ts:126. Тому не є валідним live-present-чеком.
# FOE441D·kt106266 RETIRÉ 2026-07-16 : verdict Andrij « не підходить » → FP fitment (n'est plus un FN-cap présent-attendu).
fncap = [("FOE441DH", 106266, "filtres-huiles")]
sentinelles = [("FE33826D", 29956, "filtres-carburant"), ("FE33826D", 31536, "filtres-carburant"), ("FE33826D", 117855, "filtres-carburant"),
               ("FM921", 29956, "filtres-carburant"), ("FM921", 31536, "filtres-carburant"), ("FM921", 34725, "filtres-carburant"), ("FM921", 117855, "filtres-carburant")]
allow = load_csv("docs/ALLOWLIST_STATUQUO_2026-07-14.csv", ["ref", "marque", "ktype", "vehicule", "categorie", "canal", "preuve", "raison_brute", "date"])
random.seed("live-2026-07-14")
sq_all = [(r[0], int(r[2]), r[4]) for r in allow]
REF_FILE = Path(_REF_ARG) if _REF_ARG else Path("audit_logs/triage/statuquo_reference.json")

ok = True; ncalls = 0
_cache = {}
def get(slug, kt):
    global ncalls
    if (slug, kt) not in _cache: _cache[(slug, kt)] = products(slug, kt); ncalls += 1
    return _cache[(slug, kt)]

def run(label, checks, want_present):
    global ok
    print(f"\n{label}")
    for ref, kt, slug in checks:
        prods, err = get(slug, kt)
        if err: print(f"  [ERR ] {ref}·kt{kt} [{slug}] — {err}"); ok = False; continue
        p = present(prods, ref); passed = (p == want_present); ok = ok and passed
        print(f"  [{'OK ' if passed else 'FAIL'}] {ref}·kt{kt} [{slug[:20]}] → {'PRÉSENT' if p else 'ABSENT'} (attendu {'PRÉSENT' if want_present else 'ABSENT'})")

def gate_statuquo():
    """(c) ОБМЕЖЕНА до statu-quo ЗАРАЗ-ВИДИМИХ (референс зафіксований на baseline).
    Baseline: визначає видимі → зберігає референс. Після активації: вони мають ЗАЛИШИТИСЯ присутніми."""
    global ok
    if REF_FILE.exists():
        ref = [tuple(x) for x in json.loads(REF_FILE.read_text())]
        print(f"\n(c) statu-quo RÉFÉRENCE ({len(ref)} actuellement-visibles au baseline) → doivent RESTER présents")
        run("", ref, True)
    else:
        random.seed("statuquo-2026-07-14")
        pool = random.sample(sq_all, min(50, len(sq_all)))
        visible = []
        for ref, kt, slug in pool:
            prods, err = get(slug, kt)
            if err: continue
            if present(prods, ref): visible.append([ref, kt, slug])
            if len(visible) >= 10: break
        REF_FILE.write_text(json.dumps(visible, ensure_ascii=False))
        print(f"\n(c) statu-quo : RÉFÉRENCE établie = {len(visible)} actuellement-visibles (sauvée → {REF_FILE.name})")
        for ref, kt, slug in visible: print(f"  [réf] {ref}·kt{kt} [{slug[:20]}] → PRÉSENT (baseline)")

print(f"═══ RE-SONDE LIVE — {BASE} (app déployée, filtre override actif) ═══")
run("(a) 12 FP Andrij (dont 19-171593, 24.0112 corrigés) → ABSENTS", fp12, False)
run("(b) FN-cap → PRÉSENTS", fncap, True)
gate_statuquo()
run("(d) FE33826D/FM921 (sentinelles, hors allowlist) → ABSENTS", sentinelles, False)
print(f"\nappels app = {ncalls} · RÉSULTAT : {'✅ PASS' if ok else '❌ FAIL'}")
sys.exit(0 if ok else 1)
