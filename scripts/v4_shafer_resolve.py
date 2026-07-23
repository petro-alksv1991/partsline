#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v4_shafer_resolve.py — Résolution des paires grises Shafer via les OE CONSTRUCTEUR collectés.

Entrée (futur) : SHAFER_FITMENT_COLLECTE.xlsx (Cowork) — colonnes :
    Référence | Statut | URL | Titre fitment | Dimensions | OE constructeur ("MARQUE:numéro; …")
    | Analogues | Notes
Une paire grise = (Référence Shafer × kType) issue du backlog (docs/ANDRIJ_COMPLET_2026-07-16.csv).

Doctrine (STRICTEMENT alignée sur scripts/v4_triage.py) :
  - NO_DATA n'est JAMAIS fusionné avec MATCH ;
  - un critère DUR hors tolérance (T2 MISMATCH) ⇒ FP ;
  - un OE constructeur LONG partagé avec les articles réellement LIÉS au kType ⇒ preuve de compatibilité ;
  - GARDE SENTINELLE : une réf à verdict humain/garde-fou INCOMPATIBLE (Andrij, sentinelle anti-pollution,
    denylist prod) n'est JAMAIS CONFIRMÉ_COMPATIBLE auto, quel que soit l'overlap OE (cf. §GARDE SENTINELLE).

⚠ Les linkages FORWARD (OE → kType) sont VIDES sur notre accès TecDoc (cf. T3 abandonné,
   POC_LINKAGE_CRITERIA §A « articleLinkages vide »). On ne peut donc PAS énumérer « les kTypes
   d'un OE ». On prouve l'appartenance `kType ∈ applications(OE)` par voie INVERSE, fiable et
   déjà validée par le triage : les articles GÉNUINEMENT LIÉS au kType (même genericArticleId,
   P∪M) portent-ils l'OE constructeur dans leurs oemNumbers ? Oui → compatible ; non → signal FP.

Modes :
  --calib        calibre sur 3 cas connus (fixture intégrée). N'exécute PAS le lot. [défaut]
  --xlsx PATH    lot complet depuis le xlsx Cowork → CSV shadow (docs/SHAFER_RESOLVE_SHADOW_*.csv).
                 READ-ONLY : produit un shadow, n'applique AUCUN override. GO requis pour apply.

READ-ONLY : zéro écriture prod, zéro DB, zéro override. Budget API : compteur + plafond (--max-calls).
"""
import argparse, csv, glob, json, re, ssl, sys, time, urllib.request
from collections import defaultdict
from pathlib import Path

# ── accès TecDoc (identique au triage) ─────────────────────────────────────────────────────────
env = {}
for _ln in Path(".env").read_text().splitlines():
    _ln = _ln.strip()
    if "=" in _ln and not _ln.startswith("#"):
        _k, _v = _ln.split("=", 1); env[_k] = _v.strip().strip('"').strip("'")
KEY = env["TECDOC_API_KEY"]; PROV = int(env["TECDOC_PROVIDER_ID"])
EP = env.get("TECDOC_BASE_URL", "https://webservice.tecalliance.services/pegasus-3-0").rstrip("/") + "/services/TecdocToCatDLB.jsonEndpoint"
CTX = ssl.create_default_context(); CTX.check_hostname = False; CTX.verify_mode = ssl.CERT_NONE

_CALLS = 0; _MAX_CALLS = 4000; _T0 = None
class BudgetError(RuntimeError): ...
def post(body, timeout=60):
    global _CALLS
    if _CALLS >= _MAX_CALLS:
        raise BudgetError(f"plafond API atteint ({_MAX_CALLS} appels) — ABORT budget")
    _CALLS += 1
    r = urllib.request.Request(EP, data=json.dumps(body).encode(),
                               headers={"Content-Type": "application/json", "X-Api-Key": KEY})
    return json.loads(urllib.request.urlopen(r, context=CTX, timeout=timeout).read())

norm = lambda s: re.sub(r"[^A-Z0-9]", "", str(s).upper())
def oe_num(s):
    """« CHERY 1016000577 » → « 1016000577 » ; « VW 1K0407621F » → « 1K0407621F ».
    searchType=10 exige le NUMÉRO OE nu (pas « MARQUE numéro »). L'OE est le dernier token."""
    toks = str(s).strip().split()
    return toks[-1] if toks else str(s).strip()

# ── critères T2 (repris tel quel de v4_triage.py) ──────────────────────────────────────────────
CRIT = {
    "type de filtre": ("type", True, None), "diamètre d'entrée": ("inlet", True, None),
    "diamètre de sortie": ("outlet", True, None), "filetage": ("thread", True, None),
    "diamètre extérieur": ("outer", False, 2.0), "hauteur": ("height", False, 5.0),
    "largeur": ("width", False, 3.0), "épaisseur": ("thickness", False, 2.0),
}
_CARBON_HINTS = ("charbon", "carbon", "polyphén", "polyphen", "antibacter", "antibactér",
                 "biofonction", "biofunction", "antiallerg")
def norm_filter_type(s):
    t = str(s).lower()
    return "charbon actif" if any(h in t for h in _CARBON_HINTS) else t

def parse_crit(article):
    out = {}
    for c in (article.get("articleCriteria") or []):
        d = (c.get("criteriaDescription") or "").lower()
        if "emballage" in d or "[cm]" in d:
            continue
        val = c.get("formattedValue") or c.get("rawValue")
        for kw, (key, hard, tol) in CRIT.items():
            if kw in d:
                if key in out:
                    break
                m = re.search(r"[-\d]+[.,]?\d*", str(val or ""))
                num = float(m.group().replace(",", ".")) if (m and tol is not None) else None
                out[key] = {"raw": val, "num": num, "hard": hard, "tol": tol}
                break
    return out

def parse_dims_freetext(dimstr):
    """Colonne Dimensions du xlsx = texte libre ("Ø ext 76 mm; H 143 mm; filetage M20x1.5"…).
    On mappe les mêmes clés dimensionnelles que T2. Best-effort, tolérant au format."""
    out = {}
    if not dimstr:
        return out
    s = str(dimstr).lower()
    pats = [
        (r"(?:ø\s*ext|diam(?:ètre)?\s*ext|outer)\D{0,4}(\d+[.,]?\d*)", ("outer", 2.0)),
        (r"(?:hauteur|height|\bh\b)\D{0,4}(\d+[.,]?\d*)", ("height", 5.0)),
        (r"(?:largeur|width|\bl\b)\D{0,4}(\d+[.,]?\d*)", ("width", 3.0)),
        (r"(?:épaisseur|epaisseur|thickness)\D{0,4}(\d+[.,]?\d*)", ("thickness", 2.0)),
        (r"(?:ø\s*entr|diam(?:ètre)?\s*d?['e ]?entr|inlet)\D{0,4}(\d+[.,]?\d*)", ("inlet", None)),
        (r"(?:ø\s*sort|diam(?:ètre)?\s*sort|outlet)\D{0,4}(\d+[.,]?\d*)", ("outlet", None)),
    ]
    for rx, (key, tol) in pats:
        m = re.search(rx, s)
        if m:
            num = float(m.group(1).replace(",", ".")) if tol is not None else None
            out[key] = {"raw": m.group(0), "num": num, "hard": (tol is None), "tol": tol}
    mt = re.search(r"m\s*(\d+)\s*[x×]\s*(\d+[.,]?\d*)", s)
    if mt:
        out["thread"] = {"raw": mt.group(0), "num": None, "hard": True, "tol": None}
    return out

# ── résolution OE constructeur → articles IAM ─────────────────────────────────────────────────
_oe_cache = {}
def oe_articles(oe):
    """OE constructeur → articles IAM (searchType=10 = numéro OE nu). Renvoie mfr/artno/gids/oes/crit."""
    q = oe_num(oe)
    k = norm(q)
    if k in _oe_cache:
        return _oe_cache[k]
    try:
        r = post({"getArticles": {"articleCountry": "FR", "provider": PROV, "lang": "fr", "perPage": 20, "page": 1,
                                  "searchQuery": q, "searchType": 10, "includeGenericArticles": True,
                                  "includeOEMNumbers": True, "includeArticleCriteria": True}})
        arts = r.get("articles") or []
    except BudgetError:
        raise
    except Exception:
        arts = []
    gids = set(); oes = set(); fams = set()
    for a in arts:
        for g in (a.get("genericArticles") or []):
            if g.get("genericArticleId"):
                gids.add(g["genericArticleId"])
            if g.get("genericArticleDescription"):
                fams.add(g["genericArticleDescription"])
        for o in (a.get("oemNumbers") or []):
            if o.get("articleNumber"):
                oes.add(norm(o["articleNumber"]))
    res = {"n": len(arts), "gids": gids, "oes": oes, "fams": fams,
           "sample": [(a.get("mfrName"), a.get("articleNumber")) for a in arts[:4]]}
    _oe_cache[k] = res; return res

_kt_meta_cache = {}
def ktype_meta(kType):
    if kType in _kt_meta_cache:
        return _kt_meta_cache[kType]
    try:
        j = post({"getLinkageTargets": {"linkageTargetCountry": "fr", "lang": "fr", "provider": PROV,
                                        "linkageTargetIds": {"type": "P", "id": kType}, "perPage": 2, "page": 1}})
        lt = (j.get("linkageTargets") or [{}])[0]
    except BudgetError:
        raise
    except Exception:
        lt = {}
    meta = {"manu": lt.get("mfrName"), "model": lt.get("vehicleModelSeriesName"),
            "desc": lt.get("description"), "from": lt.get("beginYearMonth"), "to": lt.get("endYearMonth"),
            "engines": [e["id"] for e in (lt.get("engines") or [])]}
    _kt_meta_cache[kType] = meta; return meta

_ref_cache = {}
def vehicle_reference(kType, gids):
    """Articles LINKED du véhicule (même genericArticleId, P∪M) → plage de critères + OE. INVERSE."""
    key = f"{kType}|{sorted(gids)}"
    if key in _ref_cache:
        return _ref_cache[key]
    meta = ktype_meta(kType)
    crit_vals = defaultdict(set); ref_oes = set(); n = 0
    for tid, ty in [(kType, "P")] + [(e, "M") for e in meta["engines"]]:
        try:
            r = post({"getArticles": {"articleCountry": "FR", "provider": PROV, "lang": "fr", "perPage": 200, "page": 1,
                                      "linkageTargetId": tid, "linkageTargetType": ty, "includeArticleCriteria": True,
                                      "includeGenericArticles": True, "includeOEMNumbers": True}})
        except BudgetError:
            raise
        except Exception:
            continue
        for a in (r.get("articles") or []):
            agids = {g.get("genericArticleId") for g in (a.get("genericArticles") or [])}
            if gids and not (agids & gids):
                continue
            n += 1
            for kk, c in parse_crit(a).items():
                crit_vals[kk].add(c["num"] if c["num"] is not None else str(c["raw"]).lower())
            for o in (a.get("oemNumbers") or []):
                if o.get("articleNumber"):
                    ref_oes.add(norm(o["articleNumber"]))
    res = {"crit": crit_vals, "oes": ref_oes, "n": n}
    _ref_cache[key] = res; return res

# ── T2 dims (repris de v4_triage.py) ──────────────────────────────────────────────────────────
def T2(piece_crit, ref):
    if not piece_crit or ref["n"] == 0:
        return "NO_DATA", "pièce (dims sheet) ou référence sans critères"
    mism = []; compared = 0
    for k, pc in piece_crit.items():
        refset = ref["crit"].get(k)
        if not refset:
            continue
        if pc["tol"] is None:
            compared += 1
            if k == "thread":
                nt = lambda s: re.search(r"m\s*(\d+)\s*[x×]\s*(\d+[.,]?\d*)", str(s).lower())
                pm = nt(pc["raw"]); pb = f"m{pm.group(1)}x{pm.group(2).replace(',', '.')}" if pm else None
                rbs = set()
                for x in refset:
                    rm = nt(x)
                    if rm: rbs.add(f"m{rm.group(1)}x{rm.group(2).replace(',', '.')}")
                if pb is None or not rbs:
                    pass
                elif pb not in rbs:
                    mism.append(f"{k}={pc['raw']}∉{list(refset)[:3]}")
            elif k == "type":
                pv = norm_filter_type(pc["raw"])
                if pv not in {norm_filter_type(x) for x in refset}:
                    mism.append(f"{k}={pc['raw']}∉{list(refset)[:3]}")
            else:
                pv = str(pc["raw"]).lower()
                if pv not in {str(x).lower() for x in refset}:
                    mism.append(f"{k}={pc['raw']}∉{list(refset)[:3]}")
        else:
            nums = [x for x in refset if isinstance(x, (int, float))]
            if not nums:
                continue
            compared += 1
            if pc["num"] is not None and not (min(nums) - pc["tol"] <= pc["num"] <= max(nums) + pc["tol"]):
                mism.append(f"{k}={pc['num']}∉[{min(nums)}-{max(nums)}]±{pc['tol']}")
    if compared == 0:
        return "NO_DATA", "aucun critère commun dims/référence"
    if mism:
        return "MISMATCH", " ; ".join(mism)
    return "MATCH", f"{compared} critères alignés"

# ── contrôle sémantique titre fitment vs meta kType ───────────────────────────────────────────
_MAKE_ALIASES = {  # familles constructeur (plateformes partagées) — tolérance marque
    "vw": {"vw", "volkswagen", "audi", "seat", "skoda", "cupra"},
    "volkswagen": {"vw", "volkswagen", "audi", "seat", "skoda"},
    "audi": {"audi", "vw", "volkswagen", "seat", "skoda"},
    "seat": {"seat", "vw", "volkswagen", "audi", "skoda"},
    "skoda": {"skoda", "vw", "volkswagen", "audi", "seat"},
    "renault": {"renault", "dacia"}, "dacia": {"dacia", "renault"},
    "peugeot": {"peugeot", "citroën", "citroen", "ds"},
    "citroën": {"citroën", "citroen", "peugeot", "ds"}, "citroen": {"citroen", "citroën", "peugeot", "ds"},
    "toyota": {"toyota", "lexus", "daihatsu"}, "lexus": {"lexus", "toyota"}, "daihatsu": {"daihatsu", "toyota"},
    "fiat": {"fiat", "alfa romeo", "lancia", "alfa", "abarth"}, "alfa romeo": {"alfa romeo", "fiat", "lancia"},
    "opel": {"opel", "vauxhall"}, "vauxhall": {"vauxhall", "opel"},
    "bmw": {"bmw", "mini"}, "mercedes": {"mercedes", "mercedes-benz"}, "mercedes-benz": {"mercedes-benz", "mercedes"},
    "geely": {"geely", "emgrand", "mk"}, "chery": {"chery"},
}
_STOP = {"berline", "grandtour", "monospace", "bicorps", "trois", "cinq", "portes", "fourgon",
         "camion", "plate", "forme", "châssis", "avant", "arrière", "sw", "van", "i", "ii", "iii"}
_ROMAN = {"i": 1, "ii": 2, "iii": 3, "iv": 4, "v": 5, "vi": 6, "vii": 7, "viii": 8}
def _toks(s):
    return [t for t in re.split(r"[^a-z0-9]+", str(s or "").lower()) if t and t not in _STOP]
def oe_makes(oes_constructeur):
    """Marques déclarées dans la colonne OE constructeur (« CHERY 1016000577 » → {chery} + famille).
    ⚠ Les titres fitment commencent par le TYPE de pièce (« Air filter Geely… ») → on ne peut PAS
    lire la marque en tête de titre ; les marques FIABLES sont celles des OE constructeur."""
    mk = set()
    for s in oes_constructeur:
        toks = str(s).strip().split()
        if len(toks) > 1:
            for part in re.split(r"[/,]", " ".join(toks[:-1]).lower()):
                part = part.strip()
                if part:
                    mk.add(part); mk |= _MAKE_ALIASES.get(part, set())
    return mk
def semantic(meta, oe_mk, title=""):
    """MATCH / MISMATCH / UNKNOWN : la marque du kType ∈ marques OE constructeur (+ familles) ?"""
    if not meta.get("manu"):
        return "UNKNOWN", "meta kType absente"
    kt_make = str(meta["manu"]).lower()
    exp = set(oe_mk)
    for t in _toks(title):                     # secours : marque connue trouvée dans le titre
        if t in _MAKE_ALIASES:
            exp.add(t); exp |= _MAKE_ALIASES[t]
    if not exp:
        return "UNKNOWN", "aucune marque OE/titre exploitable"
    if any(e and (e in kt_make or kt_make in e) for e in exp):
        return "MATCH", f"{meta['manu']} ∈ marques OE"
    return "MISMATCH", f"kType={meta['manu']} ∉ {sorted(exp)[:6]}"

# ── GARDE SENTINELLE (doctrine, au même titre que NO_DATA≠MATCH) ───────────────────────────────
# Une réf ayant DÉJÀ un verdict humain/garde-fou INCOMPATIBLE (Andrij, sentinelle anti-pollution,
# denylist appliquée en prod) ne peut JAMAIS être classée CONFIRMÉ_COMPATIBLE automatiquement, quel
# que soit le score d'overlap OE. Le verdict humain/garde-fou prime sur tout signal statistique.
# Motif : 2026-07-16, l'overlap OE (24-34 OEM Renault partagés) a produit un FAUX-compatible « fort »
# sur FE33826D — FP déjà tranché par Andrij (Mégane, liste initiale des 12). Ne jamais rejouer.
def _load_sentinels():
    frozen = {"FE33826D", "FM921"}                     # sentinelles anti-pollution (v4_fixtures_assert)
    frozen |= {"31434", "C36030", "DCF463P", "GDB1982", "LP1920", "32263", "19-171593", "529052120",
               "24.0112-0212.1", "4324901", "5700237ASX", "5505644ASX", "SB24008",
               "FE386", "FM116", "FM780", "SX839", "FM181", "SH154.13K", "SX49047", "FM2", "FE85DH", "FC67"}
    for f in glob.glob("docs/DENYLIST_*.csv"):          # + toutes les denylists appliquées en prod
        try:
            for r in csv.reader(Path(f).open(encoding="utf-8")):
                if r and r[0] and r[0].strip().lower() not in ("ref", "sku"):
                    frozen.add(r[0].strip())
        except Exception:
            pass
    return {norm(x) for x in frozen}
SENTINELS = _load_sentinels()

# ── Q5 — inférence FORT via linkageCriteria mandatory du set lié (validé TecAlliance, Patrik 2026-07-20) ──
# DOCTRINE (au même titre que NO_DATA≠MATCH et la garde sentinelle) :
#   Q5 = inférence HAUTE-CONFIANCE sanctionnée par TecAlliance : le linkageCriteria MANDATORY du set déjà lié
#   (ex. « Côté d'assemblage » confirmé sur CE véhicule) + MÊME genericArticleId + overlap OE ≥2 confirme
#   l'applicabilité d'une pièce NON liée en direct. Ce N'EST PAS un linkage direct → reste SOUMIS à la GARDE
#   SENTINELLE (qui prime, court-circuit en tête de resolve_pair) ET à une VALIDATION ANDRIJ avant le PREMIER apply.
#   Seuil overlap ≥2 (les cas 1-OE = pattern multi-fit, REJETÉS — cf. POC v4_poc_q5.py). Garde : critère mandatory
#   uniquement + set lié RICHE (≥10 même-generic), jamais 1 article isolé. Le niveau porte « FORT (Q5 — attend Andrij) ».
_bidx_cache = None
def _own_did(ref):
    global _bidx_cache
    if _bidx_cache is None:
        try: _bidx_cache = json.load(open("docs/cross-artifacts/sku_legacy_index.json"))
        except Exception: _bidx_cache = {}
    for p in _bidx_cache.get(ref, {}).get("provenance", []):
        if p.get("src") == "own" and p.get("did"): return p["did"]
    return None
def _q5_norm_cote(v):
    s = str(v or "").lower(); t = []
    if "avant" in s or "front" in s: t.append("AV")
    if "arrièr" in s or "arrier" in s or "rear" in s: t.append("AR")
    if "gauche" in s or "left" in s: t.append("G")
    if "droit" in s or "right" in s: t.append("D")
    if "supér" in s or "upper" in s: t.append("SUP")
    if "infér" in s or "lower" in s: t.append("INF")
    return "".join(t) or None
def _q5_piece_position(ref):
    b = {"articleCountry": "fr", "provider": PROV, "lang": "fr", "perPage": 1, "page": 1,
         "searchQuery": str(ref).replace(" ", ""), "searchType": 0, "searchMatchType": "exact", "includeArticleCriteria": True}
    did = _own_did(ref)
    if did: b["dataSupplierIds"] = [did]                 # cibler NOTRE marque (sinon [0] = autre marque)
    try: a = (post({"getArticles": b}).get("articles") or [{}])[0]
    except BudgetError: raise
    except Exception: a = {}
    pos = set()
    for c in (a.get("articleCriteria") or []):
        d = (c.get("criteriaDescription") or "").lower()
        if "côté d'assemblage" in d or "cote d'assemblage" in d:
            nc = _q5_norm_cote(c.get("formattedValue") or c.get("rawValue"))
            if nc: pos.add(nc)
    return pos
# catégories position-discriminées → assemblyGroupNodeIds (cadre Q5 ; hors de ces catégories, pas de Côté d'assemblage)
CATS_Q5 = {"bras-de-suspension-et-composants-associs": [100208],
           "roulement-de-roue-et-moyeu-de-roue": [100578, 100579],
           "composants-de-direction": [100199, 100012, 100594, 100591]}
_q5vref = {}
def _q5_vehicle_mandatory(kType, gids, node_ids=None):
    key = (kType, tuple(sorted(gids)), tuple(node_ids or ()))
    if key in _q5vref: return _q5vref[key]
    per_gen = defaultdict(set); cnt = defaultdict(int); meta = ktype_meta(kType)
    for tid, ty in [(kType, "P")] + [(e, "M") for e in meta["engines"]]:
        for pg in (1, 2, 3, 4):                          # paginer (comme le POC) pour capter tout le set lié riche
            body = {"articleCountry": "fr", "provider": PROV, "lang": "fr", "perPage": 100, "page": pg,
                    "linkageTargetId": tid, "linkageTargetType": ty, "includeLinkages": True, "includeGenericArticles": True}
            if node_ids: body["assemblyGroupNodeIds"] = node_ids   # borne au bon groupe (RICH atteignable)
            try:
                r = post({"getArticles": body})
            except BudgetError: raise
            except Exception: break
            arts = r.get("articles") or []
            for a in arts:
                agids = {g.get("genericArticleId") for g in (a.get("genericArticles") or [])} & set(gids)
                if not agids: continue
                for g in agids: cnt[g] += 1
                for lk in (a.get("linkages") or []):
                    for c in (lk.get("linkageCriteria") or []):
                        d = (c.get("criteriaDescription") or "").lower()
                        if ("côté d'assemblage" in d or "cote d'assemblage" in d) and c.get("isMandatory"):
                            nc = _q5_norm_cote(c.get("formattedValue") or c.get("rawValue"))
                            if nc:
                                for g in agids: per_gen[g].add(nc)
            if len(arts) < 100: break
    res = {"pos": per_gen, "n": cnt}; _q5vref[key] = res; return res
def q5_proof(ref, kType, gids, long_overlap, node_ids=None):
    """True + raison SSI overlap ≥2 + generic riche(≥10) lié + Côté d'assemblage mandatory du set lié == pièce."""
    if len(long_overlap) < 2 or not gids: return False, ""     # SEUIL overlap ≥2 (rejette le multi-fit 1-OE)
    ppos = _q5_piece_position(ref)
    if not ppos: return False, ""
    vr = _q5_vehicle_mandatory(kType, gids, node_ids)
    for g in gids:
        if vr["n"].get(g, 0) >= 10 and (ppos & vr["pos"].get(g, set())):   # generic riche + position mandatory match
            return True, f"Q5(overlap≥2 + generic {g} riche + position {sorted(ppos & vr['pos'][g])})"
    return False, ""

# ── résolution d'une paire grise ──────────────────────────────────────────────────────────────
def resolve_pair(ref, oes_constructeur, title, dims, kType, analogue_of=None, categorie=None):
    """Verdict CONFIRMÉ_COMPATIBLE / CONFIRMÉ_FP / TOUJOURS_INDÉCIDABLE / EXCLU_SENTINELLE + niveau de preuve."""
    if norm(ref) in SENTINELS:                          # GARDE SENTINELLE — verdict humain prioritaire
        return {"ref": ref, "kType": kType, "kType_meta": "", "titre_fitment": title, "oe_constructeur": "",
                "oe_resolus": 0, "oe_non_resolus": 0, "familles_oe": "", "ref_n_linked": 0, "overlap_oe": "",
                "semantique": "", "T2": "", "verdict": "EXCLU_SENTINELLE",
                "niveau_preuve": "verdict humain/garde-fou incompatible — jamais compat auto (quel que soit l'overlap)",
                "preuves": "SENTINELLE"}
    oe_norm = {norm(oe_num(o)) for o in oes_constructeur if norm(oe_num(o))}
    long_oe = {o for o in oe_norm if len(o) >= 8}
    # (a/b) résoudre les OE → gids/familles (pour filtrer l'inverse au bon genericArticle)
    gids = set(); resolved_oe = []; unresolved_oe = []; fams = set()
    for o in sorted(oe_norm):
        r = oe_articles(o)
        (resolved_oe if r["n"] else unresolved_oe).append(o)
        gids |= r["gids"]; fams |= r["fams"]
    meta = ktype_meta(kType)
    ref_v = vehicle_reference(kType, gids)
    # (c) appartenance kType ∈ applications(OE) — voie INVERSE
    overlap = sorted(oe_norm & ref_v["oes"])
    long_overlap = [o for o in overlap if len(o) >= 8]
    # (d) sémantique via marques OE constructeur (le titre commence par le TYPE de pièce, pas la marque)
    sem, sem_e = semantic(meta, oe_makes(oes_constructeur), title)
    # (e) T2 dims
    t2, t2_e = T2(parse_dims_freetext(dims), ref_v)
    # (f) verdict + niveau de preuve
    proof = []
    if long_overlap:
        proof.append(f"OE_INVERSE_OVERLAP({len(long_overlap)} long)")
    if sem != "UNKNOWN":
        proof.append(f"SEMANTIC_{sem}")
    if t2 != "NO_DATA":
        proof.append(f"T2_{t2}")
    # COMPATIBLE = preuve POSITIVE (overlap OE long même-famille), dominante et sûre même si la sheet
    #   est incomplète. FP = T2 dur  OU  (marque kType hors marques OE ET 0 overlap ET OE résolus) —
    #   conservateur (NO_DATA≠MATCH : FP seulement si les applications OE sont connues et excluent ce kType).
    if long_overlap and t2 != "MISMATCH" and sem != "MISMATCH":
        verdict = "CONFIRMÉ_COMPATIBLE"
        level = "FORT" if (sem == "MATCH" and t2 == "MATCH") else "MOYEN"
    elif t2 == "MISMATCH":
        verdict = "CONFIRMÉ_FP"; level = "FORT (dims hors tolérance)"
    elif sem == "MISMATCH" and not long_overlap and resolved_oe:
        verdict = "CONFIRMÉ_FP"; level = "MOYEN (marque kType hors applications OE + 0 overlap)"
    elif long_overlap and sem == "MISMATCH":
        verdict = "TOUJOURS_INDÉCIDABLE"; level = "conflit : overlap OE mais marque hors OE → oracle"
    elif not resolved_oe:
        verdict = "TOUJOURS_INDÉCIDABLE"; level = "OE non résolus dans TecDoc"
    else:
        verdict = "TOUJOURS_INDÉCIDABLE"; level = "aucune preuve inverse/sémantique/dim décisive"
    # (g) Q5 — rattrapage FORT d'un INDÉCIDABLE par inférence critères TecAlliance (voir DOCTRINE Q5 en tête).
    #   Ne s'applique JAMAIS sur une sentinelle (court-circuit en tête) ni sur un conflit de marque (sem==MISMATCH).
    #   Reste soumis à validation Andrij avant le premier apply → niveau porte explicitement « attend Andrij ».
    if verdict == "TOUJOURS_INDÉCIDABLE" and sem != "MISMATCH":
        q5ok, q5reason = q5_proof(ref, kType, gids, long_overlap, CATS_Q5.get(categorie))
        if q5ok:
            verdict = "CONFIRMÉ_COMPATIBLE"
            level = f"FORT (Q5 — inférence critères TecAlliance, attend validation Andrij) · {q5reason}"
            proof.append("Q5_CRITERIA")
    row = {"ref": ref, "kType": kType, "kType_meta": f"{meta.get('manu')} {meta.get('model')} · {meta.get('desc')} ({meta.get('from')}→{meta.get('to')})",
           "titre_fitment": title, "oe_constructeur": ";".join(sorted(oe_norm)),
           "oe_resolus": len(resolved_oe), "oe_non_resolus": len(unresolved_oe),
           "familles_oe": ";".join(sorted(fams))[:120], "ref_n_linked": ref_v["n"],
           "overlap_oe": ";".join(overlap), "semantique": f"{sem}({sem_e})", "T2": f"{t2}({t2_e})",
           "verdict": verdict, "niveau_preuve": level, "preuves": "+".join(proof) or "—"}
    if analogue_of:
        row["trouvee_via_analogue"] = analogue_of
    return row

# ── fixture de calibration (3 cas connus ; OE d'après la directive utilisateur) ────────────────
# ⚠ Les listes OE proviennent de la consigne (tronquée pour SX1016000577/…NB) → best-effort documenté.
CALIB = [
    {"ref": "SX1016000577", "title": "Geely MK",
     "oe": ["CHERY 1016000577", "GEELY 1016000577", "GEELY 1016003787", "DAIHATSU 1780114010",
            "DAIHATSU 1780197201", "TOYOTA 1780102070", "TOYOTA 1780114010"],
     "dims": "", "pairs": [10929, 19453]},          # VW TIGUAN (5N_), AUDI TT (8J3) — attendu CONFIRMÉ_FP
    {"ref": "SX1016000577NB", "title": "Geely MK",
     "oe": ["CHERY 1016000577", "GEELY 1016000577", "TOYOTA 1780114010"],
     "dims": "", "pairs": [10929, 19453]},          # idem
    {"ref": "SH154.56", "title": "Golf V-VI",
     "oe": ["VW 1K0407621F", "VW 1T0498621", "VW 3C0498621", "VW 5K0498621", "VW 2K0498621A",
            "VW 8J0598625", "VW 8J0598625A", "AUDI 8X0498625"],
     "dims": "", "pairs": []},                        # pas de paire grise dans notre backlog → test résolution+cohérence
]

def run_calib():
    print(f"=== CALIBRATION v4_shafer_resolve (data TecDoc {post({'getVersion':{'provider':PROV}}).get('supplierDataVersion')}) ===\n")
    for c in CALIB:
        oe_norm = {norm(oe_num(o)) for o in c["oe"]}
        print(f"■ {c['ref']}  ·  titre fitment = « {c['title'] } »  ·  {len(oe_norm)} OE constructeur")
        # (a) résolution OE
        any_gids = set(); res_ct = 0
        for o in c["oe"]:
            r = oe_articles(o)
            tag = "✅" if r["n"] else "∅"
            res_ct += 1 if r["n"] else 0
            any_gids |= r["gids"]
            print(f"    {tag} {o:22} → {r['n']:2} art  {r['sample']}  fam={sorted(r['fams'])[:2]}")
        print(f"    ⇒ OE résolus : {res_ct}/{len(c['oe'])}  ·  genericArticleIds pièce = {sorted(any_gids)}")
        # (c/d) verdict sur paires grises + cohérence kType
        if not c["pairs"]:
            print(f"    (pas de paire grise dans le backlog → cohérence kType non testable en INVERSE ;")
            print(f"     familles OE ci-dessus attendues cohérentes avec « {c['title']} ».)\n")
            continue
        for kt in c["pairs"]:
            row = resolve_pair(c["ref"], c["oe"], c["title"], c["dims"], kt)
            print(f"    kType {kt}: {row['kType_meta']}")
            print(f"       sémantique={row['semantique']}")
            print(f"       overlap_OE_inverse=[{row['overlap_oe']}]  ref_liés={row['ref_n_linked']}  T2={row['T2']}")
            print(f"       → VERDICT = {row['verdict']}  ({row['niveau_preuve']})  preuves={row['preuves']}")
        print()
    print(f"[budget] appels TecDoc = {_CALLS}")

# ── lot complet depuis xlsx (GUARD : ne s'exécute que sur demande explicite) ───────────────────
XLSX_COLS = {"ref": ["référence", "reference", "ref"], "statut": ["statut", "status"],
             "url": ["url"], "title": ["titre fitment", "titre", "fitment"],
             "dims": ["dimensions", "dims"], "oe": ["oe constructeur", "oe", "oem"],
             "analogues": ["analogues", "analogue"], "notes": ["notes", "note"]}
def _colmap(header):
    hl = [str(h or "").strip().lower() for h in header]
    m = {}
    for key, alts in XLSX_COLS.items():
        for i, h in enumerate(hl):
            if any(a == h or a in h for a in alts):
                m[key] = i; break
    return m
def read_xlsx(path):
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    m = _colmap(rows[0]); out = []
    for r in rows[1:]:
        get = lambda k: (r[m[k]] if k in m and m[k] < len(r) else None)
        out.append({"ref": get("ref"), "title": get("title"), "dims": get("dims"),
                    "oe": get("oe"), "analogues": get("analogues"), "statut": get("statut")})
    return [x for x in out if x["ref"]]
def parse_crosscodes(s, cap=40):
    """Format cross-codes RU « Кросс-коды\\nMARQUE\\nnuméro\\n… » → NUMÉROS BRUTS.
    ⚠ Les marques ici sont des marques de PIÈCES (ACDelco, ALCO FILTER…), PAS de véhicules → on ne
    les met PAS dans les marques OE (sinon faux MISMATCH sémantique). La sémantique se fera sur le TITRE.
    Heuristique ligne-numéro : sans espace + contient ≥1 chiffre + ≥4 caractères alphanum."""
    out = []; seen = set()
    for line in str(s or "").split("\n"):
        t = line.strip()
        if not t or " " in t or "\xa0" in t:      # lignes marque (espaces) ignorées
            continue
        if re.search(r"\d", t) and len(re.sub(r"[^A-Za-z0-9]", "", t)) >= 4:
            n = norm(t)
            if n and n not in seen:
                seen.add(n); out.append(t)
        if len(out) >= cap:
            break
    return out
def parse_oe_constructeur(s):
    """OE constructeur → [ "MARQUE numéro", … ]. Deux formats :
       - « MARQUE:numéro; MARQUE:num/num2 » (colonne OE propre) ;
       - « Кросс-коды\\nMARQUE\\nnuméro » (cross-codes RU) → numéros bruts (marques = pièces, ignorées)."""
    s = str(s or "")
    if "кросс" in s.lower() or "cross-code" in s.lower() or ("\n" in s and ":" not in s):
        return parse_crosscodes(s)
    out = []
    for tok in re.split(r"[;\n]", s):
        tok = tok.strip()
        if not tok:
            continue
        mm = re.match(r"\s*([A-Za-zÀ-ÿ .\-]+?)\s*[:=]\s*(.+)$", tok)
        brand, nums = (mm.group(1), mm.group(2)) if mm else ("", tok)
        for num in re.split(r"[\/,]", nums):
            num = num.strip()
            if num:
                out.append(f"{brand} {num}".strip())
    return out

def run_xlsx(path, backlog="docs/ANDRIJ_COMPLET_2026-07-16.csv"):
    stamp = time.strftime("%Y-%m-%d")
    outp = Path(f"docs/SHAFER_RESOLVE_SHADOW_{stamp}.csv")
    bl = list(csv.DictReader(open(backlog, encoding="utf-8")))
    pairs_by_ref = defaultdict(list)
    for r in bl:
        pairs_by_ref[r["ref"]].append((int(r["ktype"]), r.get("categorie")))
    sheet = read_xlsx(path)
    by_ref = {str(x["ref"]).strip(): x for x in sheet}
    results = []
    print(f"Lot Shafer : {len(sheet)} réfs xlsx · {sum(len(pairs_by_ref[str(x['ref']).strip()]) for x in sheet)} paires grises à trancher…")
    for x in sheet:
        ref = str(x["ref"]).strip()
        oe = parse_oe_constructeur(x["oe"])
        analogue_of = None
        if not oe and x.get("analogues"):           # TROUVÉE_VIA_ANALOGUE : hérite de la fiche famille
            for al in parse_oe_constructeur(x["analogues"]) + re.split(r"[;,]", str(x["analogues"])):
                cand = by_ref.get(str(al).strip())
                if cand and parse_oe_constructeur(cand["oe"]):
                    oe = parse_oe_constructeur(cand["oe"]); analogue_of = str(al).strip(); break
        for kt, cat in pairs_by_ref.get(ref, []):
            try:
                results.append(resolve_pair(ref, oe, x["title"], x["dims"], kt, analogue_of, categorie=cat))
            except BudgetError as e:
                print(f"⚠ ABORT : {e} (après {len(results)} paires)"); _flush_csv(outp, results); return
    _flush_csv(outp, results)
    print(f"✅ shadow écrit : {outp}  ·  {len(results)} paires  ·  appels API = {_CALLS}")
    from collections import Counter
    print("BILAN:", dict(Counter(r["verdict"] for r in results)))

def _flush_csv(outp, results):
    if not results:
        return
    cols = ["ref", "kType", "kType_meta", "titre_fitment", "oe_constructeur", "oe_resolus",
            "oe_non_resolus", "familles_oe", "ref_n_linked", "overlap_oe", "semantique", "T2",
            "verdict", "niveau_preuve", "preuves", "trouvee_via_analogue"]
    with outp.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore"); w.writeheader(); w.writerows(results)

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--calib", action="store_true", help="calibre sur 3 cas connus (défaut)")
    ap.add_argument("--xlsx", help="lot complet depuis le xlsx Cowork → CSV shadow (GO requis pour apply)")
    ap.add_argument("--max-calls", type=int, default=4000)
    a = ap.parse_args()
    _MAX_CALLS = a.max_calls
    _T0 = time.time()
    try:
        if a.xlsx:
            run_xlsx(a.xlsx)
        else:
            run_calib()
    except BudgetError as e:
        print(f"⚠ ABORT budget : {e}  (appels={_CALLS})"); sys.exit(20)
