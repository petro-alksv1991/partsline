#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Génère lib/matching/brand-taxonomy.json — doctrine PRIMARY/AGGREGATOR/UNCLASSIFIED.
Intrant du builder v2 (identité pair-based via jumeaux PRIMAIRES uniquement)."""
import json
from pathlib import Path

b = json.loads(Path("docs/cross-artifacts/brands_to_map.json").read_text())
mapped = sorted({x["brand_canon"] for x in b if x["channel"] == "IAM" and x.get("resolved") and x.get("data_supplier_id")})

# PRIMARY = справжній виробник деталі, авторитетна ідентичність ~1:1 (OE / tier-1 / справжній сфокусований виробник).
PRIMARY = {
    # filtres
    "ALCO", "ALCO FILTER", "AMC FILTER", "BALDWIN", "CHAMPION", "COOPERS FIAAM", "COOPERSFIAAM FILTERS",
    "DONALDSON", "FIL FILTER", "FI.BA", "FLEETGUARD", "FRAM", "HENGST FILTER", "HIFI FILTER",
    "FILTRON", "KNECHT-MAHLE", "KNECHT/MAHLE", "LUCAS FILTERS", "M-FILTER", "MFILTER", "MANN-FILTER", "MECAFILTER",
    "MISFAT", "PURFLUX", "PUROLATOR", "RYCO", "SAKURA AUTOMOTIVE", "SAKURA FILTERS AU", "SAMPIYON FILTER",
    "SOFIMA", "SOGEFIPRO", "TECNECO", "TECNECO FILTERS", "UFI", "WIX",
    # freins
    "ATE", "BENDIX", "BRECK", "BREMBO", "CIFAM", "FERODO", "FREMAX", "FTE", "GALFER", "GIRLING", "ICER",
    "JURID", "JURID/BENDIX", "LPR", "LUCAS", "METELLI", "MINTEX", "PAGID", "TEXTAR", "TRW", "TRW AUTOMOTIVE",
    "WAGNER", "ZIMMERMANN",
    # roulements / cardans
    "FAG", "FAG ZAWIESZENIE", "GMB", "ILJIN", "INA", "NSK", "NTN", "SKF", "SNR", "TIMKEN", "SPIDAN",
    # courroies / distribution / refroidissement
    "CONTITECH", "CONTINENTAL", "DAYCO", "GATES", "HUTCHINSON",
    # direction / suspension
    "LEMFORDER", "MONROE", "MOOG", "SASIC", "TEKNOROT", "TALOSA", "IMPERGOM",
    # OE / électrique / injection / joints / moteur
    "BOSCH", "DENSO", "DELPHI", "VALEO", "HELLA", "MAGNETI MARELLI", "MOTORCRAFT", "MANDO", "AUTLOG",
    "MONARK", "CORTECO",
}

# AGGREGATOR = full-liner / дистриб'ютор / марка-дім / re-badge (широкий похідний каталог → забруднення).
AGGREGATOR = {
    "1A FIRST AUTOMOTIVE", "A.P.", "ABE", "ACKOJA", "AKRON-MALO", "AL-KO", "ALLIED NIPPON", "ALPHA FILTER",
    "ALPHA-FILTER", "AMC", "ASHIKA", "ASHUKI", "AS METAL", "ASMETAL", "ASVA", "AUTOMEGA", "AVS AUTOPARTS",
    "AYD", "BBR AUTOMOTIVE", "BGA", "BIRTH", "BLUE PRINT", "BORG & BECK", "BORG&BECK", "BORSEHUNG", "BSG",
    "BTA", "BUGIAD", "COMLINE", "CTR", "DELLO/AUTOMEGA", "DENCKERMANN", "DIAMAX", "DIEDERICHS", "DJ PARTS",
    "EUROREPAR", "FAI", "FAI AUTOPARTS", "FAST", "FEBEST", "FEBI BILSTEIN", "FIRST LINE", "FISPA",
    "FORMPART", "FORMPART/OTOFORM", "FRAP", "FRIGAIR", "GSP", "HANS PRIES", "HANS PRIES (TOPRAN)",
    "HERTH+BUSS JAKOPARTS", "HOFFER", "IAP QUALITY PARTS", "JAKOPARTS", "JAPAN PARTS", "JAPANPARTS",
    "JAPKO", "JC PREMIUM", "JP GROUP", "JPN", "KAMOKA", "KAVO PARTS", "KRAFT", "KRAFT AUTOMOTIVE",
    "KOLBENSCHMIDT", "KSH EUROPE", "LYNXAUTO", "MAPCO", "MASTER-SPORT", "MASUMA", "MAXGEAR", "MEAT&DORIA", "METZGER",
    "MEYLE", "MGA", "MILES", "MOTAQUIP", "MOTIP", "MULLER FILTER", "NAPA", "NIPPARTS", "NK", "NPS",
    "NTY", "OMNICRAFT", "OPEN PARTS", "OPTIMAL", "OTOFORM/FORMPART", "PEX", "QUINTON HAZELL", "QUICK STEER",
    "RIDEX", "RTS", "RUVILLE", "RYME", "SCT", "SIVENTO", "SKV", "STELLOX", "SWAG", "TECNOCAR", "TRISCAN",
    "TRUCKTEC", "TRUCKTEC AUTOMOTIVE", "TYC", "URO PARTS", "VAICO", "VEMO", "VIKA", "WILMINK GROUP",
    "WOKING", "ZAFFO", "ZF PARTS",
}

# cas frontières documentés (décision + raison)
BORDER = {
    "SWAG": "marque-maison FEBI BILSTEIN → AGGREGATOR",
    "HANS PRIES (TOPRAN)": "distributeur maison TOPRAN/Hans Pries → AGGREGATOR",
    "MEYLE": "fabrique sa ligne HD mais full-liner à catalogue large → AGGREGATOR (prudence)",
    "MAGNETI MARELLI": "équipementier OE mais marque large → PRIMARY (capacité OE), à surveiller",
    "KOLBENSCHMIDT": "KS = fabricant pièces MOTEUR (pistons/paliers), PAS filtres/freins → AGGREGATOR. Sentinelle prouvée : KS 50014711 polluait FE33826D ET FM921 (cross-largeur) → FP. Reclassé v3.",
    "MULLER FILTER": "vrai fabricant de filtres MAIS cross large + pollueur empirique (FM834/FE33826D) → AGGREGATOR (prudence)",
    "GSP": "fabricant cardans/roulements mais catalogue large → AGGREGATOR (prudence)",
    "FAI": "full-liner UK (distribution) → AGGREGATOR",
    "BGA": "fabrique des joints mais full-liner → AGGREGATOR (prudence)",
    "RUVILLE": "marque kits (groupe Schaeffler) dérivée → AGGREGATOR (prudence)",
    "CORTECO": "Freudenberg, vrai fabricant joints/supports → PRIMARY",
    "MANDO": "équipementier OE coréen → PRIMARY",
    "CONTINENTAL": "maison ATE/VDO/ContiTech, OE → PRIMARY",
}

prim, aggr, unc = [], [], []
for m in mapped:
    if m in PRIMARY: prim.append(m)
    elif m in AGGREGATOR: aggr.append(m)
    else: unc.append(m)

tax = {
    "meta": {
        "built": "2026-07-11", "version": "bt1",
        "criterion": ("PRIMARY = fabricant réel / tier-1 OE de la pièce, identité autoritaire ~1:1 "
                      "(les marques vers lesquelles les autres catalogues croisent). "
                      "AGGREGATOR = distributeur / full-liner / marque-maison / re-badge, catalogue dérivé "
                      "large → source de pollution cross-réf. UNCLASSIFIED = non tranché → TRAITÉ COMME "
                      "AGGREGATOR par prudence (exclu de l'identité pair-based), listé pour revue. "
                      "Seuls les jumeaux PRIMARY constituent l'identité d'un SKU dans le builder v2."),
        "builder_policy": ("Identité pair-based (builder v2) = own-ref (toute marque, identité propre) + "
                           "jusqu'à 15 jumeaux PRIMARY en ORDRE D'AUTORITÉ (OE/tier-1 d'abord). "
                           "L'ORDRE est le fix (le K=3 v1 échouait car des agrégateurs occupaient le top-3 "
                           "et éjectaient le vrai jumeau) ; le CAP=15 est une focalisation anti-largeur "
                           "(listes primaires larges, médiane 22/SKU). SKU tronqués (>15 jumeaux primaires) : "
                           "flag identity_truncated + queue stockée → rattrapage chirurgical en QA (une PERTE "
                           "n'est CONFIRMÉE qu'après épuisement de la queue). K=15 sûr par preuve, pas par choix."),
    },
    "primary": sorted(prim),
    "aggregator": sorted(aggr),
    "unclassified_treated_as_aggregator": sorted(unc),
    "border_cases": BORDER,
}
Path("lib/matching/brand-taxonomy.json").write_text(json.dumps(tax, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"taxonomie : PRIMARY={len(prim)} · AGGREGATOR={len(aggr)} · UNCLASSIFIED={len(unc)} (→agrégateur)")
print("UNCLASSIFIED (revue) :", ", ".join(sorted(unc)))
