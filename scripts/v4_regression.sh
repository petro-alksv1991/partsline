#!/usr/bin/env bash
# Набір нерегресії V4 — ОДНА команда (npm run v4:regression). PASS/FAIL по кожному асерту.
# Запускати ПЕРЕД будь-яким перемиканням і ПІСЛЯ кожної щомісячної перебудови індексу.
# Exit 0 = все PASS · 1 = хоча б один FAIL. Нуль DB, нуль VIS (shadow на /tmp/allstock.tsv).
set -uo pipefail
cd "$(dirname "$0")/.."

if [ ! -f /tmp/allstock.tsv ]; then
  echo "❌ /tmp/allstock.tsv absent (export stock prod requis pour le shadow)."; exit 1
fi

# 1) config fixtures déterministe (6 véhicules de référence)
cat > /tmp/v4_fixtures.json <<'EOF'
[
 {"plate":"BV776KW","kType":10878,"cats":["compresseur-de-climatisation"]},
 {"plate":"EA063ZY","kType":117855,"cats":["filtres-carburant"]},
 {"plate":"EM561AQ","kType":2481,"cats":["compresseur-de-climatisation","filtres-carburant","filtres-huiles","filtres-air","plaquettes-de-frein"]},
 {"plate":"DG503JB","kType":101110,"cats":["filtres-carburant","filtres-huiles","filtres-air","plaquettes-de-frein","disques-de-frein"]},
 {"plate":"DS914AA","kType":106266,"cats":["compresseur-de-climatisation","filtres-carburant","filtres-huiles","filtres-air","plaquettes-de-frein"]},
 {"plate":"CA177WY","kType":31536,"cats":["filtres-carburant","filtres-huiles","plaquettes-de-frein"]},
 {"plate":"BD577NW","kType":31997,"cats":["filtres-air"]},
 {"plate":"AD591BQ","kType":26848,"cats":["filtre-d-habitacle"]},
 {"plate":"DG341TH","kType":10929,"cats":["composants-et-courroie-accessoire"]},
 {"plate":"DY581ZT","kType":59067,"cats":["bras-de-suspension-et-composants-associs"]},
 {"plate":"BV776KW","kType":10878,"cats":["joints-rotule-et-composants-associs"]},
 {"plate":"QA-kt111920","kType":111920,"cats":["plaquettes-de-frein"]},
 {"plate":"QA-kt55508","kType":55508,"cats":["plaquettes-de-frein"]},
 {"plate":"QA-kt10442","kType":10442,"cats":["compresseur-de-climatisation","composants-de-direction"]},
 {"plate":"QA-kt16882","kType":16882,"cats":["amortisseur"]},
 {"plate":"QA-kt33866","kType":33866,"cats":["disques-de-frein"]},
 {"plate":"QA-SB24008-15965","kType":15965,"cats":["plaquettes-de-frein"]},
 {"plate":"QA-SB24008-19354","kType":19354,"cats":["plaquettes-de-frein"]},
 {"plate":"QA-SB24008-19413","kType":19413,"cats":["plaquettes-de-frein"]},
 {"plate":"QA-SB24008-30942","kType":30942,"cats":["plaquettes-de-frein"]},
 {"plate":"QA-SB24008-32870","kType":32870,"cats":["plaquettes-de-frein"]},
 {"plate":"QA-SB24008-34931","kType":34931,"cats":["plaquettes-de-frein"]},
 {"plate":"QA-SB24008-107941","kType":107941,"cats":["plaquettes-de-frein"]},
 {"plate":"QA-SB24008-119852","kType":119852,"cats":["plaquettes-de-frein"]},
 {"plate":"QA-SB24008-131250","kType":131250,"cats":["plaquettes-de-frein"]},
 {"plate":"AZ624RJ","kType":33307,"cats":["filtres-carburant"]},
 {"plate":"AP903CN","kType":19453,"cats":["filtres-carburant"]},
 {"plate":"BW099RJ","kType":713,"cats":["filtres-carburant"]},
 {"plate":"CX206PJ","kType":19844,"cats":["filtres-air"]},
 {"plate":"BL270LH","kType":19444,"cats":["filtres-carburant"]},
 {"plate":"ET896TP","kType":122732,"cats":["roulement-de-roue-et-moyeu-de-roue"]},
 {"plate":"FV270MY","kType":129081,"cats":["filtres-air"]},
 {"plate":"HJ548BK","kType":17781,"cats":["filtres-carburant"]},
 {"plate":"CL105JV","kType":19518,"cats":["filtres-carburant"]},
 {"plate":"DB925NC","kType":32161,"cats":["filtres-carburant"]}
]
EOF

# 2) shadow V3 vs V4 (config flags prod)
echo "▶ shadow fixtures (V3 vs V4)…"
MATCHING_V2=on MATCHING_V3=on MATCHING_ENGINE_STRICT=on MATCHING_BRIDGE_SHAFER_ONLY=on \
  npx tsx scripts/v4_shadow.ts /tmp/v4_fixtures.json >/dev/null 2>&1
if [ $? -ne 0 ]; then echo "❌ FAIL : le shadow n'a pas tourné."; exit 1; fi

# 3) assertions (sentinelles anti-pollution + FN cap récupérés + intégrité index)
python3 scripts/v4_fixtures_assert.py
rc_fix=$?

# 4) sentinelles sprint parity (garde denylist FE33826D + garde 404 endpoint explain) — pur, sans réseau/DB
echo "▶ sentinelles parity…"
npx tsx scripts/v4_parity_sentinels.ts
rc_par=$?

[ $rc_fix -eq 0 ] && [ $rc_par -eq 0 ] && exit 0 || exit 1
