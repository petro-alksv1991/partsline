#!/usr/bin/env bash
# FINAL LEVERS — Workstream D : re-build mensuel de l'index V4 (idempotent).
# Enchaîne : (stock) → v4_build_index.py → v4_gen_runtime_index.py → rapport diff → v4:regression.
# Écrit lib/matching/sku-legacy-index.json + docs/index_builds/<date>.md. Exit ≠0 si le rebuild ou la
# non-régression échoue (l'index régénéré DOIT passer v4:regression avant toute PR). Pérenne (tracké).
set -uo pipefail
cd "$(dirname "$0")/.."

DATE="${REBUILD_DATE:-$(date +%Y-%m-%d)}"
REPORT_DIR="docs/index_builds"
PREV=".prev-sku-legacy-index.json"
mkdir -p "$REPORT_DIR" docs/cross-artifacts

# 1) Stock : /tmp/allstock.tsv (live) sinon snapshot committé (dégradé, cf. workflow CI).
STOCK_SOURCE="${STOCK_SOURCE:-}"
if [ ! -f /tmp/allstock.tsv ]; then
  if [ -f scripts/data/allstock.snapshot.tsv.gz ]; then
    gunzip -c scripts/data/allstock.snapshot.tsv.gz > /tmp/allstock.tsv
    STOCK_SOURCE="${STOCK_SOURCE:-snapshot-committed}"
    echo "⚠ /tmp/allstock.tsv absent → snapshot committé (rebuild DÉGRADÉ)."
  else
    echo "❌ Ni /tmp/allstock.tsv ni scripts/data/allstock.snapshot.tsv.gz → rebuild impossible."; exit 2
  fi
else STOCK_SOURCE="${STOCK_SOURCE:-live}"; fi
echo "▶ stock source : $STOCK_SOURCE ($(wc -l < /tmp/allstock.tsv) lignes)"

# 2) Sauvegarde de l'index courant (pour le diff)
cp lib/matching/sku-legacy-index.json "$PREV" 2>/dev/null || echo '{}' > "$PREV"

# 3) Pipeline builder → runtime index
echo "▶ v4_build_index.py…";      python3 scripts/v4_build_index.py       || { echo "❌ builder KO"; rm -f "$PREV"; exit 3; }
echo "▶ v4_gen_runtime_index.py…"; python3 scripts/v4_gen_runtime_index.py || { echo "❌ gen runtime KO"; rm -f "$PREV"; exit 4; }

# 4) Rapport de diff
python3 scripts/v4_index_build_report.py "$PREV" lib/matching/sku-legacy-index.json "$REPORT_DIR/${DATE}.md" "$STOCK_SOURCE" "$DATE" || echo "⚠ rapport diff non généré (non bloquant)"
rm -f "$PREV"

# 5) Non-régression (sentinelles incluses) — BLOQUANT : l'index régénéré doit passer avant toute PR.
echo "▶ v4:regression (bloquant)…"
bash scripts/v4_regression.sh || { echo "❌ v4:regression KO sur l'index régénéré → rejeté (pas de PR)."; exit 5; }

echo "✅ Rebuild + rapport + non-régression OK → $REPORT_DIR/${DATE}.md"
