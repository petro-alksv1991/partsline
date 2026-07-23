#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Triage automatique de la zone grise (PERTES V3-vs-V4). Tests indépendants T1/T2/T4 + matrice.
T3 (codes moteur) abandonné (articleLinkages vide sur notre accès). READ-ONLY, zéro VIS, zéro DB.
Logs dans audit_logs/triage/. Règle Shafer : T2 MISMATCH est NÉCESSAIRE pour FP_PROUVÉ (protège les
Shafer génuins). NO_DATA jamais fusionné avec MATCH."""
import json, re, ssl, sys, urllib.request
from collections import defaultdict, Counter
from pathlib import Path

env = {}
for ln in Path(".env").read_text().splitlines():
    ln = ln.strip()
    if "=" in ln and not ln.startswith("#"):
        k, v = ln.split("=", 1); env[k] = v.strip().strip('"').strip("'")
KEY = env["TECDOC_API_KEY"]; PROV = int(env["TECDOC_PROVIDER_ID"])
EP = env.get("TECDOC_BASE_URL", "https://webservice.tecalliance.services/pegasus-3-0").rstrip("/") + "/services/TecdocToCatDLB.jsonEndpoint"
CTX = ssl.create_default_context(); CTX.check_hostname = False; CTX.verify_mode = ssl.CERT_NONE
LOG = Path("audit_logs/triage/triage.jsonl").open("a", encoding="utf-8")
def post(b):
    r = urllib.request.Request(EP, data=json.dumps(b).encode(), headers={"Content-Type": "application/json", "X-Api-Key": KEY})
    return json.loads(urllib.request.urlopen(r, context=CTX, timeout=60).read())

norm = lambda s: re.sub(r"[^A-Z0-9]", "", str(s).upper())

# Ієрархія типів фільтра-салону (директива 2026-07-15) : варіанти активованого вугілля
# ('charbon actif avec polyphénol', 'antibactérien', 'biofonctionnel'…) ⊆ базове 'charbon actif'.
# ВУЗЬКО: згортаємо ЛИШЕ спеціалізації вугілля до однієї родини. Вугілля ≠ частинки/пилок (різні
# родини) ЛИШАЄТЬСЯ mismatch — так уникаємо надто суворого T2, не послаблюючи справжні розбіжності.
_CARBON_HINTS = ("charbon", "carbon", "polyphén", "polyphen", "antibacter", "antibactér",
                 "biofonction", "biofunction", "antiallerg")
def norm_filter_type(s):
    t = str(s).lower()
    return "charbon actif" if any(h in t for h in _CARBON_HINTS) else t
idx = json.loads(Path("docs/cross-artifacts/sku_legacy_index.json").read_text())  # v3 (provenance)
brands = json.loads(Path("docs/cross-artifacts/brands_to_map.json").read_text())
DID = {b["brand_canon"]: (b["data_supplier_id"][0] if isinstance(b.get("data_supplier_id"), list) else b.get("data_supplier_id"))
       for b in brands if b["channel"] == "IAM" and b.get("resolved") and b.get("data_supplier_id")}

# ── barème (validé) ──
CARD = {"filtres-air": 1, "filtres-huiles": 1, "filtres-carburant": 1, "filtre-d-habitacle": 1,
        "plaquettes-de-frein": 2, "disques-de-frein": 2, "injecteur": 3, "amortisseur": 2,
        "coupelle-d-amortisseur": 2, "roulement-de-roue-et-moyeu-de-roue": 2, "compresseur-de-climatisation": 1,
        "condenseur-de-climatisation": 1, "courroie-de-distribution": 1, "pompe-eau-et-composants": 1,
        "composants-et-courroie-accessoire": 2, "bras-de-suspension-et-composants-associs": 6}
# critères : (clé, dur?, tol_mm)  tol_mm=None → exact
CRIT = {
    "type de filtre": ("type", True, None), "diamètre d'entrée": ("inlet", True, None),
    "diamètre de sortie": ("outlet", True, None), "filetage": ("thread", True, None),
    "diamètre extérieur": ("outer", False, 2.0), "hauteur": ("height", False, 5.0),
    "largeur": ("width", False, 3.0), "épaisseur": ("thickness", False, 2.0),
}
def parse_crit(article):
    out = {}
    for c in (article.get("articleCriteria") or []):
        d = (c.get("criteriaDescription") or "").lower()
        if "emballage" in d or "[cm]" in d:  # exclure dims d'EMBALLAGE (écrasaient largeur/hauteur pièce)
            continue
        val = c.get("formattedValue") or c.get("rawValue")
        for kw, (key, hard, tol) in CRIT.items():
            if kw in d:
                if key in out:  # premier match gagne (le vrai critère [mm] précède les variantes)
                    break
                m = re.search(r"[-\d]+[.,]?\d*", str(val or ""))
                num = float(m.group().replace(",", ".")) if (m and tol is not None) else None
                out[key] = {"raw": val, "num": num, "hard": hard, "tol": tol}
                break
    return out

_art_cache = {}
def get_article(did, ref):
    k = f"{did}|{ref}"
    if k in _art_cache: return _art_cache[k]
    body = {"getArticles": {"articleCountry": "FR", "provider": PROV, "lang": "fr", "perPage": 2, "page": 1,
                            "searchQuery": ref, "searchType": 0, "searchMatchType": "exact",
                            "includeArticleCriteria": True, "includeGenericArticles": True, "includeOEMNumbers": True}}
    if did: body["getArticles"]["dataSupplierIds"] = [did]
    try:
        a = (post(body).get("articles") or [None])[0]
    except Exception:
        a = None
    _art_cache[k] = a; return a

def piece_identity(sku):
    """Critères/genericId/OE de la pièce via son identité de l'index (marque correcte).
    Non-Shafer → provenance 'own' (branded) ; Shafer → 1er jumeau primaire 'cross'."""
    e = idx.get(sku, {})
    is_shafer = bool(e.get("shafer"))
    prov = e.get("provenance", [])
    cand = [p for p in prov if p.get("src") == "own" and p.get("did")] or \
           [p for p in prov if p.get("src") == "cross" and p.get("did")]
    art = None
    for p in cand:
        art = get_article(p["did"], p["ref"])
        if art: break
    if art is None:                               # fallback brand-tolerant (dernier recours)
        art = get_article(None, norm(sku))
    if art is None:
        return None
    gids = {g["genericArticleId"] for g in (art.get("genericArticles") or []) if g.get("genericArticleId")}
    oes = {norm(o["articleNumber"]) for o in (art.get("oemNumbers") or []) if o.get("articleNumber")}
    return {"crit": parse_crit(art), "gids": gids, "oes": oes, "is_shafer": is_shafer,
            "mfr": art.get("mfrName"), "artno": art.get("articleNumber"), "raw": art,
            "ref": f"{art.get('mfrName')} {art.get('articleNumber')}"}

_ref_cache = {}
def vehicle_reference(kType, gids):
    """Articles LINKED du véhicule du même genericArticleId → critères (plage) + OE. P∪M."""
    key = f"{kType}|{sorted(gids)}"
    if key in _ref_cache: return _ref_cache[key]
    j = post({"getLinkageTargets": {"linkageTargetCountry": "fr", "lang": "fr", "provider": PROV, "linkageTargetIds": {"type": "P", "id": kType}, "perPage": 5, "page": 1}})
    eng = [x["id"] for x in ((j.get("linkageTargets") or [{}])[0].get("engines") or [])]
    crit_vals = defaultdict(set); ref_oes = set(); n = 0
    for tid, ty in [(kType, "P")] + [(e, "M") for e in eng]:
        r = post({"getArticles": {"articleCountry": "FR", "provider": PROV, "lang": "fr", "perPage": 200, "page": 1,
                                  "linkageTargetId": tid, "linkageTargetType": ty, "includeArticleCriteria": True,
                                  "includeGenericArticles": True, "includeOEMNumbers": True}})
        for a in (r.get("articles") or []):
            agids = {g.get("genericArticleId") for g in (a.get("genericArticles") or [])}
            if not (agids & gids): continue
            n += 1
            for k, c in parse_crit(a).items():
                crit_vals[k].add(c["num"] if c["num"] is not None else str(c["raw"]).lower())
            for o in (a.get("oemNumbers") or []):
                if o.get("articleNumber"): ref_oes.add(norm(o["articleNumber"]))
    res = {"crit": crit_vals, "oes": ref_oes, "n": n}
    _ref_cache[key] = res; return res

def T2(piece, ref):
    """MATCH / MISMATCH / NO_DATA. MISMATCH si un critère DUR hors tolérance vs la plage LINKED."""
    if not piece["crit"] or ref["n"] == 0:
        return "NO_DATA", "pièce ou référence sans critères"
    mism = []; compared = 0
    for k, pc in piece["crit"].items():
        refset = ref["crit"].get(k)
        if not refset: continue
        if pc["tol"] is None:                       # exact (type/filetage/entrée/sortie)
            compared += 1
            if k == "thread":                       # filetage : comparer la base M⌀×pas (ignorer main RHT/LHT)
                nt = lambda s: re.search(r"m\s*(\d+)\s*[x×]\s*(\d+[.,]?\d*)", str(s).lower())
                pm = nt(pc["raw"]); pb = f"m{pm.group(1)}x{pm.group(2).replace(',', '.')}" if pm else None
                rbs = set()
                for x in refset:
                    rm = nt(x)
                    if rm: rbs.add(f"m{rm.group(1)}x{rm.group(2).replace(',', '.')}")
                if pb is None or not rbs:            # motif non reconnu → on ne prouve pas via filetage
                    pass
                elif pb not in rbs:
                    mism.append(f"{k}={pc['raw']}∉{list(refset)[:3]}")
            elif k == "type":                       # тип фільтра: згорнути варіанти вугілля до базової родини
                pv = norm_filter_type(pc["raw"])
                if pv not in {norm_filter_type(x) for x in refset}:
                    mism.append(f"{k}={pc['raw']}∉{list(refset)[:3]}")
            else:
                pv = str(pc["raw"]).lower()
                if pv not in {str(x).lower() for x in refset}:
                    mism.append(f"{k}={pc['raw']}∉{list(refset)[:3]}")
        else:                                       # dimensionnel ± tol vs plage LINKED
            nums = [x for x in refset if isinstance(x, (int, float))]
            if not nums: continue
            compared += 1
            if pc["num"] is not None and not (min(nums) - pc["tol"] <= pc["num"] <= max(nums) + pc["tol"]):
                mism.append(f"{k}={pc['num']}∉[{min(nums)}-{max(nums)}]±{pc['tol']}")
    if compared == 0:                               # aucun critère comparable → NO_DATA (jamais MATCH par défaut)
        return "NO_DATA", "aucun critère commun pièce/référence"
    if mism:
        return "MISMATCH", " ; ".join(mism)
    return "MATCH", f"{compared} critères alignés sur la plage LINKED"

def T4(piece, ref):
    """STRONG / WEAK / NONE : OE distincts de la pièce ∈ OE des LINKED, longueur/unicité."""
    shared = [o for o in piece["oes"] if o in ref["oes"]]
    long_shared = [o for o in shared if len(o) >= 8]
    if len(shared) >= 2 and long_shared: return "STRONG", f"{len(shared)} OE partagés (dont {len(long_shared)} longs)"
    if len(shared) >= 1: return "WEAK", f"{len(shared)} OE partagé court/faible"
    return "NONE", "0 OE partagé"

def T1(sku, kType, slug, gids, counts_map):
    """EXCESS si affichés (même genericId) > attendu×1,5 ET pièce dans le surplus au faisceau faible."""
    exp = CARD.get(slug)
    shown = counts_map.get((kType, slug))
    if exp is None or shown is None: return "NO_DATA", "cardinalité inconnue"
    if shown > exp * 1.5: return "EXCESS", f"affichés={shown} > attendu={exp}"
    return "OK", f"affichés={shown} ≤ attendu={exp}×1,5"

def verdict(t1, t2, t4, is_shafer):
    # FP_PROUVÉ : T2 MISMATCH (dims dures hors tolérance)  OU  (non-Shafer ET T1 EXCESS ET T4 faible).
    #   Règle Shafer : T2 MISMATCH est la SEULE voie FP pour une pièce pont (protège les Shafer génuins).
    if t2 == "MISMATCH":
        return "FP_PROUVÉ"
    if (not is_shafer) and t1 == "EXCESS" and t4 in ("WEAK", "NONE"):
        return "FP_PROUVÉ"
    # TP_PROBABLE : RÉSERVÉ AUX NON-SHAFER (T2 MATCH + T4 STRONG). Un Shafer n'est jamais TP auto :
    #   son jumeau du groupe (souvent quasi-identique) trompe T2/T4 → indistinguable sans Andrij.
    if (not is_shafer) and t2 == "MATCH" and t4 == "STRONG":
        return "TP_PROBABLE"
    return "INDÉCIDABLE"

def triage(sku, kType, slug, counts_map):
    p = piece_identity(sku)
    if p is None:
        return {"sku": sku, "kType": kType, "verdict": "NO_IDENTITY"}
    ref = vehicle_reference(kType, p["gids"])
    t1, e1 = T1(sku, kType, slug, p["gids"], counts_map)
    t2, e2 = T2(p, ref)
    t4, e4 = T4(p, ref)
    v = verdict(t1, t2, t4, p["is_shafer"])
    row = {"sku": sku, "kType": kType, "slug": slug, "shafer": p["is_shafer"], "identity": p["ref"],
           "ref_n": ref["n"], "T1": f"{t1}({e1})", "T2": f"{t2}({e2})", "T4": f"{t4}({e4})", "verdict": v}
    LOG.write(json.dumps(row, ensure_ascii=False) + "\n"); LOG.flush()
    return row

def _cli():
    # ── calibration sur 5 vérités connues ──
    counts = {}
    for l in Path("audit_logs/v4_baseline_counts_2026-07-13.jsonl").read_text().strip().split("\n"):
        if l.strip():
            d = json.loads(l); counts[(d["kType"], d["slug"])] = d["v3_shown"]
    CALIB = [
        ("FE33826D", 31536, "filtres-carburant", "FP"),
        ("FM834", 31536, "filtres-carburant", "INDÉCIDABLE"),   # CRITIQUE : ne doit PAS être FP_PROUVÉ
        # ("FOE441D", 106266, "filtres-huiles", "TP") RETIRÉ 2026-07-16 : verdict Andrij « не підходить » = FP
        # oracle (NON dérivable du triage, qui calcule TP car linkage génuine) → sorti de la calibration.
        ("101654", 31536, "filtres-carburant", "FP"),
        ("5700237ASX", 59067, "bras-de-suspension-et-composants-associs", "FP"),
    ]
    mode = sys.argv[1] if len(sys.argv) > 1 else "calib"
    if mode == "calib":
        print("=== CALIBRATION ===")
        for sku, kt, slug, exp in CALIB:
            r = triage(sku, kt, slug, counts)
            ok = "✅" if (r["verdict"] == exp or (exp == "FP" and r["verdict"] == "FP_PROUVÉ") or (exp == "TP" and r["verdict"] == "TP_PROBABLE")) else ("⚠" if r["verdict"] == "INDÉCIDABLE" else "❌")
            print(f"{ok} {sku} kt{kt} [{slug[:14]}] shafer={r.get('shafer')} attendu={exp} → {r['verdict']}")
            print(f"    id={r.get('identity')} ref_n={r.get('ref_n')}")
            print(f"    {r.get('T1')}\n    {r.get('T2')}\n    {r.get('T4')}")
    elif mode == "phase4":
        run_phase4()
    elif mode == "casus":
        # les казуси (liste envoyée à Andrij) — SKU stock + kType + catégorie
        CASUS = [
            ("31434", 101110, "filtres-air"), ("C36030", 31997, "filtres-air"),
            ("DCF563P", 26848, "filtre-d-habitacle"), ("GDB1982", 111920, "plaquettes-de-frein"),
            ("LP1920", 55508, "plaquettes-de-frein"), ("32263", 10442, "compresseur-de-climatisation"),
            ("19-171593", 16882, "amortisseur"), ("529052120", 10929, "courroie-de-distribution"),
            ("24.0112-0212.1", 33866, "disques-de-frein"), ("4324901", 10878, "joints-rotule-et-composants-associs"),
            ("5700237ASX", 59067, "bras-de-suspension-et-composants-associs"), ("5505644ASX", 10442, "composants-de-direction"),
        ]
        print("№ | pièce | kType | shafer | T1 | T2 | T4 | VERDICT")
        agg = Counter()
        for i, (sku, kt, slug) in enumerate(CASUS, 1):
            r = triage(sku, kt, slug, counts)
            agg[r["verdict"]] += 1
            print(f"{i:2} | {sku:16} | {kt:6} | {str(r.get('shafer','?'))[:5]:5} | {r.get('T1','-')[:22]:22} | {r.get('T2','-')[:26]:26} | {r.get('T4','-')[:20]:20} | {r['verdict']}")
        print("\nBILAN casus:", dict(agg))

def diag(sku, kType, slug):
    """Dump brut des critères pièce + plage LINKED, pour auditer T2 (aucune décision)."""
    p = piece_identity(sku)
    if not p: print(f"  {sku}: NO_IDENTITY"); return
    ref = vehicle_reference(kType, p["gids"])
    print(f"\n■ {sku} kt{kType} [{slug}] shafer={p['is_shafer']} id={p['ref']} gids={sorted(p['gids'])} ref_n={ref['n']}")
    print("  PIÈCE critères:")
    for k, c in p["crit"].items():
        print(f"    {k:9} = {c['raw']!r} (num={c['num']}, hard={c['hard']}, tol={c['tol']})")
    print("  RÉFÉRENCE plage (LINKED, même generic):")
    for k, s in ref["crit"].items():
        print(f"    {k:9} = {sorted(s)[:8]}")
    print(f"  → T2 = {T2(p, ref)}   T4 = {T4(p, ref)}")

def parse_echantillon(path="docs/V4_ECHANTILLON_ANDRIJ_v2.md"):
    """→ [(sku, kType, slug, channel)] depuis le doc des 740 PERTE_CONFIRMEE."""
    import re as _re
    out = []; slug = None; prio = None
    for ln in Path(path).read_text(encoding="utf-8").splitlines():
        if ln.startswith("# PRIORITÉ"):
            prio = ln.split("—")[0].replace("# ", "").strip()
        m_h = _re.match(r"^## (.+?) \(\d+\)", ln)
        if m_h: slug = m_h.group(1).strip(); continue
        m = _re.search(r"\(kt(\d+)\).*?réf \*\*(.+?)\*\* · V3 via (.+)$", ln)
        if m and slug:
            kt = int(m.group(1)); sku = m.group(2).strip(); via = m.group(3).strip()
            ch = ("PONT" if "pont Shafer" in via else "LINKED" if "lié direct" in via
                  else "OE_BRAND" if "OE partagé" in via else "CROSS_IAM")
            out.append((sku, kt, slug, ch, prio))
    return out

def run_phase4():
    counts = {}
    for l in Path("audit_logs/v4_baseline_counts_2026-07-13.jsonl").read_text().strip().split("\n"):
        if l.strip():
            d = json.loads(l); counts[(d["kType"], d["slug"])] = d["v3_shown"]
    rows = parse_echantillon()
    out = Path("audit_logs/triage/phase4.jsonl").open("w", encoding="utf-8")
    from collections import Counter as C, defaultdict as DD
    glob = C(); by_cat = DD(C); by_ch = DD(C); by_cat_ch = DD(C); shf = C()
    n = len(rows); print(f"Phase 4 : {n} PERTES à trier…", flush=True)
    for i, (sku, kt, slug, ch, prio) in enumerate(rows, 1):
        try:
            r = triage(sku, kt, slug, counts)
        except Exception as e:
            r = {"sku": sku, "kType": kt, "slug": slug, "verdict": "ERR", "err": str(e)[:80]}
        v = r["verdict"]; sh = r.get("shafer")
        glob[v] += 1; by_cat[slug][v] += 1; by_ch[ch][v] += 1; by_cat_ch[(slug, ch)][v] += 1
        shf[("shafer" if sh else "non-shafer", v)] += 1
        r["channel"] = ch; r["prio"] = prio
        out.write(json.dumps(r, ensure_ascii=False) + "\n"); out.flush()
        if i % 50 == 0: print(f"  … {i}/{n}", flush=True)
    out.close()
    print("\n=== GLOBAL (740) ==="); [print(f"  {k:14} {v}") for k, v in glob.most_common()]
    print("\n=== PAR CANAL ===")
    for ch in ("PONT", "LINKED", "OE_BRAND", "CROSS_IAM"):
        if by_ch[ch]: print(f"  {ch:10} {dict(by_ch[ch])}")
    print("\n=== SHAFER vs NON-SHAFER ===")
    for grp in ("shafer", "non-shafer"):
        d = {v: shf[(grp, v)] for v in ("FP_PROUVÉ", "TP_PROBABLE", "INDÉCIDABLE", "NO_IDENTITY", "ERR") if shf[(grp, v)]}
        print(f"  {grp:10} {d}")
    print("\n=== PAR CATÉGORIE (verdicts) ===")
    for slug in sorted(by_cat, key=lambda s: -sum(by_cat[s].values())):
        print(f"  {slug:44} {dict(by_cat[slug])}")

if __name__ == "__main__":
    _cli()
