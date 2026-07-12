#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
shafer_cross_pipeline.py — Етап 0–1 архітектури матчингу partsline.net
=======================================================================
Очищення та підготовка файлу кросів Shafer перед побудовою таблиці
резолюції SKU → TecDoc articleIds.

Вхід:  shafercross07052024.xls (фактично xlsx, попри розширення .xls)
Вихід: ./out/
  shafer_cross_clean.csv   — очищені кроси з каналом, тіром і прапорцями
  excluded_rows.csv        — виключені рядки з причиною (аудит, нічого не губимо)
  ambiguity_report.csv     — референси, спільні для ≥2 SKU (індекс колізій)
  brands_to_map.json       — канонічні бренди для мапінгу на mfrId/dataSupplierId
                             через getBrands (заповнює Claude Code, Етап 0)
  sku_index.json           — унікальні SKU для звіту покриття проти стоку БД
  stats.json               — метрики якості для журналу аудиту

Доктрина (узгоджено з MATCHING_V2):
  * Матчинг ЗАВЖДИ парою (бренд, нормалізована референція) — ніколи реф соло
  * Виключення: чисто числові ≤6 символів, реф <3 символів, сміттєві бренди
  * Канали: OE (бренд-виробник авто), IAM (постачальник), GENERIC_OE
    (бренд "OE"/"MARKET (OEM)" — потребує резолюції перед використанням)
  * Самопосилання SHAFER→SHAFER не будують міст у TecDoc — виключаються

Запуск: python3 shafer_cross_pipeline.py <шлях_до_xls> [--out DIR]
"""

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

import pandas as pd

# ---------------------------------------------------------------------------
# Канонізація брендів
# ---------------------------------------------------------------------------

# Бренди-виробники авто (канал OE). Ключ = канонічна форма.
# Родини брендів: OE-номери спільні всередині родини (VAG, PSA, FIAT-GROUP…),
# тому мапимо варіанти на родину — гейт OE_BRAND у рушії приймає будь-який
# mfrId родини для чутливих категорій.
OE_CANON = {
    "VAG": ["VAG", "VW", "AUDI", "SKODA", "SEAT", "VW (SVW)", "VW (FAW)",
             "AUDI (FAW)", "VW/SEAT", "A VW", "B VW", "J VW"],
    "MERCEDES-BENZ": ["MERCEDES", "MERCEDES-BENZ", "O.D. MERCEDES-BENZ",
                       "SK1 MERCEDES-BENZ", "SMART"],
    "BMW": ["BMW", "MINI", "O.D. BMW", "BMW (BRILLIANCE)"],
    "FORD": ["FORD", "FORD USA", "FORD MOTOR COMPANY", "FORD ASIA / OCEANIA"],
    "OPEL-GM": ["OPEL", "VAUXHALL", "GM", "GMC", "GENERAL MOTORS",
                 "CHEVROLET", "DAEWOO"],
    "RENAULT": ["RENAULT", "DACIA", "RENAULT (RVI)", "RENAULT TRUCKS"],
    "PSA": ["PEUGEOT", "CITROEN", "CITROËN", "CITROEN/PEUGEOT",
             "PEUGEOT/CITROEN", "CITROEN (DF-PSA)"],
    "FIAT-GROUP": ["FIAT", "LANCIA", "ALFA ROMEO", "FIAT/ALFA/LANCIA"],
    "TOYOTA": ["TOYOTA", "LEXUS", "TOYOTA (GAC)"],
    "NISSAN": ["NISSAN"],
    "HONDA": ["HONDA"],
    "MAZDA": ["MAZDA"],
    "MITSUBISHI": ["MITSUBISHI"],
    "SUZUKI": ["SUZUKI"],
    "SUBARU": ["SUBARU"],
    "HYUNDAI-KIA": ["HYUNDAI", "KIA", "HYUNDAI/KIA", "MOBIS"],
    "VOLVO": ["VOLVO", "OE VOLVO TRUCK"],
    "CHRYSLER": ["CHRYSLER", "CHRYSLER/MOPAR", "MOPAR", "MOPAR PARTS",
                  "JEEP", "DODGE"],
    "JLR": ["JAGUAR", "LAND ROVER", "LANDROVER", "LAND ROVER   ROVER",
             "ROVER", "MG ROVER", "ROVER/AUSTIN", "CROSLAND ROVER"],
    "PORSCHE": ["PORSCHE"],
    "SAAB": ["SAAB"],
    "IVECO": ["IVECO", "OE IVECO"],
    "MAN": ["MAN", "OE M.A.N."],
    "DAF": ["DAF"],
    "SCANIA": ["SCANIA"],
    "ISUZU": ["ISUZU", "OE ISUZU"],
    "SSANGYONG": ["SSANGYONG"],
    "TESLA": ["TESLA", "TESLA MOTORS", "TESLA MODEL"],
    "LADA": ["LADA", "VAZ"],
    "GAZ": ["GAZ"], "ZAZ": ["ZAZ"], "UAZ": ["UAZ"],
    "CHERY": ["CHERY"], "GEELY": ["GEELY"],
}

# Патерни брудних OE-міток: "OE MERCEDES OE MERCEDES", "OE VW 2 - OE VW 1"…
# Витягуємо перше слово-бренд після "OE " і мапимо на родину.
OE_DIRTY_RE = re.compile(r"^(?:O\.?E\.?|OE)\s+([A-Z][A-Z .-]+?)(?:\s+OE\b|\s+\d|\s*-|$)")
OE_DIRTY_LOOKUP = {
    "MERCEDES": "MERCEDES-BENZ", "DB TRUCK": "MERCEDES-BENZ",
    "VW": "VAG", "SKODA": "VAG",
    "RENAULT": "RENAULT", "RVI": "RENAULT",
    "TOYOTA": "TOYOTA", "NISSAN": "NISSAN", "HYUNDAI": "HYUNDAI-KIA",
    "KIA": "HYUNDAI-KIA", "FORD": "FORD", "OPEL": "OPEL-GM",
    "FIAT": "FIAT-GROUP", "BMW": "BMW", "PEUGEOT": "PSA",
    "MITSUBISHI": "MITSUBISHI", "MITSUBIS": "MITSUBISHI",
    "SUZUKI": "SUZUKI", "VOLVO": "VOLVO", "CHRYSLER": "CHRYSLER",
    "ISUZU": "ISUZU", "IVECO": "IVECO", "M.A.N.": "MAN", "DAF": "DAF",
}

# Алиаси IAM-брендів (той самий dataSupplier під різними написаннями)
IAM_ALIASES = {
    "MANN": "MANN-FILTER", "MANN FILTER": "MANN-FILTER",
    "MANN (CHINA MARKET)": "MANN-FILTER",
    "FEBI": "FEBI BILSTEIN",
    "HENGST": "HENGST FILTER",
    "LEMFOERDER": "LEMFORDER", "LEMFOERDER_OR": "LEMFORDER",
    "SAKURA": "SAKURA AUTOMOTIVE",
    "OTTO ZIMMERMANN": "ZIMMERMANN",
    "BOSCH FILTRY": "BOSCH",
    "MASTER-SPORT GERMANY": "MASTER-SPORT",
    "SCT GERMANY": "SCT",
    "KNECHT": "KNECHT/MAHLE", "MAHLE": "KNECHT/MAHLE",
    "MAHLE ORIGINAL": "KNECHT/MAHLE",
    "COOPERSFIAAM": "COOPERSFIAAM FILTERS", "FIAAM": "COOPERSFIAAM FILTERS",
    "WIX EUROPE": "WIX", "WIX FILTERS": "WIX",
}

# Узагальнені OE-мітки без виробника: реф є, бренд невідомий →
# канал GENERIC_OE, використання лише після резолюції в TecDoc (Етап 1)
GENERIC_OE = {"OE", "MARKET (OEM)", "KOREA (OEM)", "OEM"}

NORM_RE = re.compile(r"[^A-Z0-9]")


def norm_ref(ref: str) -> str:
    """Канонічна нормалізація референції: тільки [A-Z0-9], верхній регістр.
    ІНВАРІАНТ: та сама функція має застосовуватись у рушії матчингу
    до референцій TecDoc (articleNumber, oemNumbers) — інакше пари
    ніколи не зійдуться. Перевіряється аудитом I3."""
    return NORM_RE.sub("", str(ref).upper())


def build_oe_lookup() -> dict:
    lut = {}
    for canon, variants in OE_CANON.items():
        for v in variants:
            lut[v] = canon
    return lut


def canon_brand(raw: str, oe_lut: dict) -> tuple[str, str]:
    """Повертає (канонічний_бренд, канал): OE / IAM / GENERIC_OE / SELF / TRASH."""
    b = str(raw).upper().strip()
    b = re.sub(r"\s+", " ", b)
    if not b or b == "NAN":
        return ("", "TRASH")
    if b == "SHAFER":
        return ("SHAFER", "SELF")
    if b in GENERIC_OE:
        return ("GENERIC_OE", "GENERIC_OE")
    if b in oe_lut:
        return (oe_lut[b], "OE")
    m = OE_DIRTY_RE.match(b)
    if m:
        key = m.group(1).strip()
        for frag, canon in OE_DIRTY_LOOKUP.items():
            if key.startswith(frag):
                return (canon, "OE")
        return ("GENERIC_OE", "GENERIC_OE")
    # бренд, схожий на референцію, що втекла в колонку бренду (FOE059198405D…)
    if re.fullmatch(r"[A-Z]{0,3}\d[\dA-Z-]*", b) and sum(c.isdigit() for c in b) >= 4:
        return (b, "TRASH")
    b = IAM_ALIASES.get(b, b)
    return (b, "IAM")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("xls", help="шлях до shafercross*.xls")
    ap.add_argument("--out", default="out", help="директорія виходу")
    args = ap.parse_args()

    outdir = Path(args.out)
    outdir.mkdir(parents=True, exist_ok=True)

    # УВАГА: файл клієнта має розширення .xls, але всередині — xlsx (zip).
    # openpyxl читає його; xlrd — ні. Не «виправляти» на xlrd.
    df = pd.read_excel(args.xls, engine="openpyxl")
    df.columns = ["sku", "source_brand", "xref", "xbrand"]
    n_raw = len(df)

    df["sku"] = df["sku"].astype(str).str.strip()
    df["source_brand"] = df["source_brand"].astype(str).str.strip()

    oe_lut = build_oe_lookup()
    canon = df["xbrand"].map(lambda b: canon_brand(b, oe_lut))
    df["xbrand_canon"] = canon.map(lambda t: t[0])
    df["channel"] = canon.map(lambda t: t[1])
    df["xnorm"] = df["xref"].map(norm_ref)

    # ------------------------------------------------------------------
    # Прапорці виключення (порядок = пріоритет причини в журналі)
    # ------------------------------------------------------------------
    df["excl_reason"] = ""
    df.loc[df["xref"].isna() | (df["xnorm"] == ""), "excl_reason"] = "EMPTY_REF"
    df.loc[(df["excl_reason"] == "") & (df["channel"] == "TRASH"),
           "excl_reason"] = "TRASH_BRAND"
    df.loc[(df["excl_reason"] == "") & (df["channel"] == "SELF"),
           "excl_reason"] = "SELF_CROSS"           # SHAFER→SHAFER: мосту немає
    df.loc[(df["excl_reason"] == "") & (df["xnorm"].str.len() < 3),
           "excl_reason"] = "REF_TOO_SHORT"         # "2", "G1", "15"…
    df.loc[(df["excl_reason"] == "")
           & df["xnorm"].str.fullmatch(r"\d{1,6}").fillna(False),
           "excl_reason"] = "NUMERIC_LE6"           # доктрина V2: колізійний клас

    # дедуплікація ПІСЛЯ нормалізації — 3.9k точних дублів у сирому файлі
    keep = df["excl_reason"] == ""
    clean = df[keep].drop_duplicates(subset=["sku", "xnorm", "xbrand_canon"]).copy()
    excluded = df[~keep].copy()
    n_dups = int(keep.sum() - len(clean))

    # ------------------------------------------------------------------
    # Тіри доказовості (споживає рушій резолюції, Етап 1)
    #   T1 — OE-канал: гейт для чутливих категорій
    #   T2 — відомий IAM-бренд: пара (dataSupplierId, xnorm)
    #   T0 — GENERIC_OE: використовувати ЛИШЕ після резолюції searchType=1
    # ------------------------------------------------------------------
    clean["tier"] = "T2"
    clean.loc[clean["channel"] == "OE", "tier"] = "T1"
    clean.loc[clean["channel"] == "GENERIC_OE", "tier"] = "T0"

    # індекс неоднозначності: та сама (бренд, реф) у ≥2 SKU — фізично можливо
    # (один хрест покриває кілька артикулів), але кожен випадок = кандидат
    # на хибнопозитив і мусить пройти лінковку TecDoc, а не мапитись напряму
    amb = (clean.groupby(["xbrand_canon", "xnorm"])["sku"]
                .agg(["nunique", lambda s: ";".join(sorted(set(s))[:10])]))
    amb.columns = ["sku_count", "sku_sample"]
    amb = amb[amb["sku_count"] >= 2].sort_values("sku_count", ascending=False)
    amb_keys = set(amb.index)
    clean["ambiguous_pair"] = [
        (b, r) in amb_keys for b, r in zip(clean["xbrand_canon"], clean["xnorm"])
    ]

    # ------------------------------------------------------------------
    # Вихідні артефакти
    # ------------------------------------------------------------------
    cols = ["sku", "source_brand", "xref", "xnorm", "xbrand", "xbrand_canon",
            "channel", "tier", "ambiguous_pair"]
    clean[cols].to_csv(outdir / "shafer_cross_clean.csv", index=False)
    excluded[["sku", "source_brand", "xref", "xnorm", "xbrand",
              "excl_reason"]].to_csv(outdir / "excluded_rows.csv", index=False)
    amb.reset_index().to_csv(outdir / "ambiguity_report.csv", index=False)

    # бренди для мапінгу getBrands → заповнити mfr_id / data_supplier_id
    brand_counts = Counter(zip(clean["xbrand_canon"], clean["channel"]))
    brands = [
        {"brand_canon": b, "channel": ch, "rows": n,
         "mfr_id": None, "data_supplier_id": None}
        for (b, ch), n in sorted(brand_counts.items(), key=lambda x: -x[1])
        if ch in ("OE", "IAM")
    ]
    (outdir / "brands_to_map.json").write_text(
        json.dumps(brands, ensure_ascii=False, indent=1), encoding="utf-8")

    skus = sorted(clean["sku"].unique())
    (outdir / "sku_index.json").write_text(
        json.dumps({"count": len(skus), "skus": skus}, ensure_ascii=False),
        encoding="utf-8")

    stats = {
        "rows_raw": n_raw,
        "rows_clean": len(clean),
        "rows_excluded": int(len(excluded)),
        "exact_duplicates_removed": n_dups,
        "excl_breakdown": excluded["excl_reason"].value_counts().to_dict(),
        "sku_unique": len(skus),
        "channel_breakdown": clean["channel"].value_counts().to_dict(),
        "tier_breakdown": clean["tier"].value_counts().to_dict(),
        "ambiguous_pairs": int(len(amb)),
        "ambiguous_rows_share": round(float(clean["ambiguous_pair"].mean()), 4),
        "brands_iam": sum(1 for b in brands if b["channel"] == "IAM"),
        "brands_oe_families": sum(1 for b in brands if b["channel"] == "OE"),
    }
    (outdir / "stats.json").write_text(
        json.dumps(stats, ensure_ascii=False, indent=1), encoding="utf-8")

    print(json.dumps(stats, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
