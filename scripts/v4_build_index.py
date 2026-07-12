#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""V4 builder offline: sku -> Set<legacyArticleId>.
Стратегія per-SKU: спершу own-ref + близнюки відомих марок за пріоритетом, early-stop K=3.
Кеш пар (did,ref)->[legacyIds] персистується (відновлюваний). READ-ONLY TecDoc, нуль VIS, нуль DB.
Вхід: /tmp/allstock.tsv (cat, code, crossCode, title). Вихід: docs/cross-artifacts/."""
import json, re, ssl, sys, time, urllib.error, urllib.request
from pathlib import Path

sys.path.insert(0, "scripts")
from shafer_cross_pipeline import canon_brand, build_oe_lookup  # noqa

ART = Path("docs/cross-artifacts")
OUT = ART / "sku_legacy_index.json"
CACHE_P = ART / "pair_resolve_cache.json"
PROG = ART / "v4_build_progress.log"
# BUILDER v3 — ПОЛІТИКА: pair-based ідентичність = own-ref + ПОВНА ПЕРВИННА ідентичність (без cap) +
# own-ref BRAND-TOLERANT для SKU без марки в TecDoc. QA v2 (recovery loop) довела, що cap
# K=15 пропускав 117 зв'язаних близнюків у хвості (14% FN) → cap прибрано. Агрегатори лишаються поза
# ідентичністю (див. lib/matching/brand-taxonomy.json), тож множина лишається ⊆ міст V3 (суворіше).
# Залишок = справжнє питання-оракул (сентинелі FE33826D/FM921 = мусять лишатись ВІДСУТНІ = анти-FP
# тримається без cap). CAP=дуже великий → identity_truncated=False всюди (без відсікання, без виправдань у QA).
PRIMARY_CAP = 100000

env = {}
for ln in Path(".env").read_text().splitlines():
    ln = ln.strip()
    if "=" in ln and not ln.startswith("#"):
        k, v = ln.split("=", 1); env[k] = v.strip().strip('"').strip("'")
KEY = env["TECDOC_API_KEY"]; PROV = int(env["TECDOC_PROVIDER_ID"])
BASE = env.get("TECDOC_BASE_URL", "https://webservice.tecalliance.services/pegasus-3-0").rstrip("/")
EP = BASE + "/services/TecdocToCatDLB.jsonEndpoint"
# TLS: РЕАЛЬНА перевірка сертифіката, якщо є `certifi` (CI/prod); репли без перевірки
# ЛИШЕ якщо локальне сховище сертифікатів Python неповне (macOS/Python без certifi). Ендпойнт
# TecAlliance має ВАЛІДНИЙ сертифікат (fetch у Node перевіряє без проблем) — це НЕ ненадійний
# ендпойнт, лише обхід локального середовища. На CI: `pip install certifi` → перевірка активна.
CTX = ssl.create_default_context()
try:
    import certifi
    CTX.load_verify_locations(certifi.where())
except Exception:
    CTX.check_hostname = False; CTX.verify_mode = ssl.CERT_NONE

norm = lambda s: re.sub(r"[^A-Z0-9]", "", str(s).upper())
oe_lut = build_oe_lookup()
brands = json.loads((ART / "brands_to_map.json").read_text(encoding="utf-8"))
DID = {}          # brand_canon -> did (premier si liste)
LICENSE = {}      # brand_canon -> taxonomy (resolved / OUT_OF_LICENSE / ...)
for b in brands:
    if b["channel"] == "IAM":
        d = b.get("data_supplier_id")
        if b.get("resolved") and d:
            DID[b["brand_canon"]] = d[0] if isinstance(d, list) else d
        LICENSE[b["brand_canon"]] = b.get("taxonomy") or ("RESOLVED" if b.get("resolved") else "UNRESOLVED")

# BUILDER v2: ідентичність = лише близнюки PRIMARY (агрегатори виключені з cross-réf). Версіонована доктрина.
_tax = json.loads(Path("lib/matching/brand-taxonomy.json").read_text(encoding="utf-8"))
PRIMARY_BRANDS = set(_tax["primary"])
# ПОРЯДОК АВТОРИТЕТУ: спершу OE/tier-1 крос-доменні, потім лідери за родиною → гарантує, що
# справжній близнюк (часто велика OE-марка) потрапляє в топ PRIMARY_CAP. Не в списку = ранг 100.
AUTHORITY_ORDER = [
    # OE-гіганти крос-доменні
    "BOSCH", "VALEO", "DENSO", "DELPHI", "CONTINENTAL", "MAGNETI MARELLI", "HELLA",
    # фільтри
    "MANN-FILTER", "KNECHT/MAHLE", "KNECHT-MAHLE", "HENGST FILTER", "FILTRON", "PURFLUX", "UFI",
    "MECAFILTER", "SOFIMA", "WIX", "FRAM", "CHAMPION", "COOPERSFIAAM FILTERS", "COOPERS FIAAM",
    "SOGEFIPRO", "PUROLATOR", "DONALDSON", "HIFI FILTER", "SAKURA AUTOMOTIVE", "FLEETGUARD", "BALDWIN",
    # гальма
    "TRW", "TRW AUTOMOTIVE", "BREMBO", "FERODO", "ATE", "TEXTAR", "JURID", "PAGID", "MINTEX",
    "ZIMMERMANN", "BENDIX", "LPR", "METELLI", "CIFAM", "GALFER", "BRECK", "FREMAX", "WAGNER", "GIRLING", "ICER", "FTE",
    # підшипники / шруси
    "SKF", "FAG", "INA", "NSK", "NTN", "SNR", "TIMKEN", "GMB", "ILJIN", "SPIDAN",
    # ремені / охолодження
    "GATES", "CONTITECH", "DAYCO", "HUTCHINSON",
    # кермо / підвіска / сальники / двигун
    "LEMFORDER", "MONROE", "MOOG", "SASIC", "TEKNOROT", "TALOSA", "IMPERGOM", "CORTECO",
    "KOLBENSCHMIDT", "MANDO", "MOTORCRAFT", "AUTLOG", "MONARK", "LUCAS", "LUCAS FILTERS",
]
AUTH = {b: i for i, b in enumerate(AUTHORITY_ORDER)}

# порядок пріоритету марок (сильне покриття TecDoc) -> canon
PRIO_RAW = ["MANN-FILTER", "KNECHT", "MAHLE", "HENGST", "BOSCH", "FILTRON", "MECAFILTER",
            "PURFLUX", "WIX FILTERS", "UFI", "SOFIMA", "BLUE PRINT", "FEBI BILSTEIN",
            "CHAMPION", "FRAM", "KAMOKA", "CLEAN FILTERS", "VALEO", "DELPHI", "DENSO"]
PRIO = {}
for i, r in enumerate(PRIO_RAW):
    c, ch = canon_brand(r, oe_lut)
    if ch == "IAM":
        PRIO.setdefault(c, i)

cache = json.loads(CACHE_P.read_text()) if CACHE_P.exists() else {}
_calls = [0]

def resolve(did, ref):
    """(did,ref) -> [legacyArticleId] через getArticles exact + includeGenericArticles. Кешовано."""
    key = f"{did}|{ref}"
    if key in cache:
        return cache[key]
    body = {"getArticles": {"articleCountry": "FR", "provider": PROV, "lang": "fr", "perPage": 20,
                            "page": 1, "searchQuery": ref, "searchType": 0, "searchMatchType": "exact",
                            "dataSupplierIds": [did], "includeGenericArticles": True}}
    for attempt in range(4):
        try:
            req = urllib.request.Request(EP, data=json.dumps(body).encode(),
                                         headers={"Content-Type": "application/json", "X-Api-Key": KEY})
            with urllib.request.urlopen(req, context=CTX, timeout=90) as r:
                j = json.loads(r.read())
            _calls[0] += 1
            ids = []
            for a in (j.get("articles") or []):
                for g in (a.get("genericArticles") or []):
                    lid = g.get("legacyArticleId")
                    if lid is not None:
                        ids.append(lid)
            ids = sorted(set(ids))
            cache[key] = ids
            return ids
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(2 * (attempt + 1)); continue
            cache[key] = []; return []
        except Exception:
            time.sleep(1); continue
    cache[key] = []; return []

def resolve_tolerant(ref):
    """own-ref BRAND-TOLERANT (канал ref-only, SKU без марки в TecDoc): артикул(и) з ТОЧНИМ номером будь-якої
    марки (searchType=0, searchMatchType=exact) -> [legacyArticleId]. Кешовано під ключем 'T|ref'."""
    key = f"T|{ref}"
    if key in cache:
        return cache[key]
    body = {"getArticles": {"articleCountry": "FR", "provider": PROV, "lang": "fr", "perPage": 20, "page": 1,
                            "searchQuery": ref, "searchType": 0, "searchMatchType": "exact", "includeGenericArticles": True}}
    for attempt in range(4):
        try:
            req = urllib.request.Request(EP, data=json.dumps(body).encode(),
                                         headers={"Content-Type": "application/json", "X-Api-Key": KEY})
            with urllib.request.urlopen(req, context=CTX, timeout=90) as r:
                j = json.loads(r.read())
            _calls[0] += 1
            ids = sorted({g.get("legacyArticleId") for a in (j.get("articles") or []) for g in (a.get("genericArticles") or []) if g.get("legacyArticleId") is not None})
            cache[key] = ids
            return ids
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(2 * (attempt + 1)); continue
            cache[key] = []; return []
        except Exception:
            time.sleep(1); continue
    cache[key] = []; return []

def own_brand_canon(title, code):
    """Витягує власну марку з назви (вікно 1-3 слова -> розв'язаний IAM canon)."""
    toks = re.findall(r"[A-Za-zÀ-ÿ&+\-]{2,}", title)
    for w in (3, 2, 1):
        for i in range(len(toks) - w + 1):
            cand = " ".join(toks[i:i + w])
            c, ch = canon_brand(cand, oe_lut)
            if ch == "IAM" and c in DID:
                return c
    return None

def parse_crosses(cc):
    """crossCode -> [(brand_canon, ref)] розв'язані близнюки PRIMARY, дедупліковані (v2: агрегатори виключені)."""
    out = []
    for tok in cc.split(","):
        tok = tok.strip()
        if not tok or ":" not in tok:
            continue  # голий номер без марки = не розв'язується в пару -> skip
        b, ref = tok.split(":", 1)
        ref = norm(ref)
        if len(ref) < 3:
            continue
        c, ch = canon_brand(b, oe_lut)
        if ch == "IAM" and c in DID and c in PRIMARY_BRANDS:  # v2 : PRIMARY only (pas d'agrégateur)
            out.append((c, ref))
    return out

def main():
    rows = [l.split("\t") for l in Path("/tmp/allstock.tsv").read_text().strip().split("\n")]
    result = {}
    t0 = time.time()
    for idx, r in enumerate(rows):
        cat = r[0] if len(r) > 0 else ""
        code = norm(r[1]) if len(r) > 1 else ""
        cc = r[2] if len(r) > 2 else ""
        title = r[3] if len(r) > 3 else ""
        sku = r[1].strip() if len(r) > 1 else ""
        is_shafer = "shafer" in title.lower()

        # кандидати: own branded (якщо марка в TecDoc) АБО own_ref_tolerant (Shafer/Noname) + близнюки PRIMARY
        cands = []  # (did, ref, brand_canon, source)
        seen = set()
        ob = own_brand_canon(title, code)          # марка продукту в TecDoc (None = Shafer/Noname)
        tolerant_ids = []
        if ob and code and (DID[ob], code) not in seen:
            cands.append((DID[ob], code, ob, "own")); seen.add((DID[ob], code))
        elif ob is None and code and not (len(code) <= 6 and code.isdigit()):
            # own-ref BRAND-TOLERANT: лише для SKU без марки в TecDoc, ТОЧНИЙ збіг, NUMERIC_LE6 виключено
            tolerant_ids = resolve_tolerant(code)
        primary = parse_crosses(cc)                             # PRIMARY only (v2)
        primary.sort(key=lambda x: AUTH.get(x[0], 100))         # порядок авторитету (справжній фікс)
        # ДИВЕРСИФІКОВАНИЙ head: round-robin ≤2 réf/марку в порядку авторитету → покриває ~8 марок у 15
        # слотах (щоб плідна марка як BOSCH не залила head і не викинула справжнього близнюка TRW).
        by_brand = {}
        for c, ref in primary:
            by_brand.setdefault(c, []).append(ref)
        head, PER_BRAND = [], 2
        for lim in (PER_BRAND, None):                            # прохід 1: ≤2/марку; прохід 2: решта
            for c, refs in by_brand.items():
                for ref in (refs[:PER_BRAND] if lim else refs[PER_BRAND:]):
                    if len(head) < PRIMARY_CAP and (c, ref) not in head:
                        head.append((c, ref))
        head_set = set(head)
        tail = [(c, ref) for c, ref in primary if (c, ref) not in head_set]
        for c, ref in head:
            if (DID[c], ref) in seen:
                continue
            cands.append((DID[c], ref, c, "cross")); seen.add((DID[c], ref))

        legacy = {}   # legacyId -> provenance
        for did, ref, bc, src in cands:
            for lid in resolve(did, ref):
                legacy.setdefault(lid, {"did": did, "ref": ref, "brand": bc, "src": src})
        for lid in tolerant_ids:                               # canal own_ref_tolerant (tagué, cuttable seul)
            legacy.setdefault(lid, {"did": None, "ref": code, "brand": None, "src": "own_ref_tolerant"})

        # інструментація аудиту: відсічення тегується + нерозв'язаний хвіст (для точкового доопрацювання в QA)
        identity_truncated = len(primary) > PRIMARY_CAP
        tail_pairs = [{"brand": c, "ref": ref} for c, ref in tail]

        if legacy:
            cause = None
        elif not cands:
            # жодної розв'язної пари: розрізняє OUT_OF_LICENSE / brand gap
            lic = set()
            for tok in cc.split(","):
                if ":" in tok:
                    c, ch = canon_brand(tok.split(":", 1)[0], oe_lut)
                    lic.add(LICENSE.get(c, "UNRESOLVED"))
            cause = "OUT_OF_LICENSE" if "OUT_OF_LICENSE" in lic else "NO_PRIMARY_TWIN"
        else:
            cause = "ALL_ZERO_RESOLUTION"

        result[sku] = {"cat": cat, "shafer": is_shafer, "n_cand": len(cands),
                       "n_primary": len(primary), "identity_truncated": identity_truncated, "tail": tail_pairs,
                       "legacyIds": sorted(legacy.keys()),
                       "provenance": [{"legacyId": k, **v} for k, v in legacy.items()],
                       "cause": cause}

        if idx % 100 == 0 or idx == len(rows) - 1:
            done = idx + 1
            cov = sum(1 for v in result.values() if v["legacyIds"])
            msg = (f"{done}/{len(rows)}  couverts={cov} ({100*cov/done:.1f}%)  "
                   f"appels={_calls[0]}  cache={len(cache)}  {time.time()-t0:.0f}s")
            PROG.write_text(msg + "\n")
            print(msg, flush=True)
            CACHE_P.write_text(json.dumps(cache))  # checkpoint

    CACHE_P.write_text(json.dumps(cache))
    OUT.write_text(json.dumps(result, ensure_ascii=False))
    print(f"\nDONE · appels API={_calls[0]} · paires cachées={len(cache)} · {time.time()-t0:.0f}s")

if __name__ == "__main__":
    main()
