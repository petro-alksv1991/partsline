#!/usr/bin/env bash
# Тест надійності matching — ЗАФІКСОВАНИЙ протокол, відтворюваний ОДНІЄЮ командою (before/after
# незаперечний). Та сама конфігурація (99 авто × 49 категорій, docs/cross-artifacts/
# v4_reliability_config_FROZEN.json), ті самі прод-флаги, та сама методологія/пороги, що й baseline
# 2026-07-13. Використання: bash scripts/v4_reliability_run.sh <tag>   (напр. after_2026-08-15)
set -uo pipefail
cd "$(dirname "$0")/.."
TAG="${1:?tag обов'язковий (напр. after_2026-08-15)}"
CFG=docs/cross-artifacts/v4_reliability_config_FROZEN.json
[ -f /tmp/allstock.tsv ] || { echo "❌ /tmp/allstock.tsv відсутній (потрібен експорт прод-стоку)"; exit 1; }
[ -f "$CFG" ] || { echo "❌ зафіксована конфігурація відсутня: $CFG"; exit 1; }
echo "▶ shadow надійності (зафіксована конфіг 99×49, прод-флаги) — tag=$TAG (~1г)…"
MATCHING_V2=on MATCHING_V3=on MATCHING_ENGINE_STRICT=on MATCHING_BRIDGE_SHAFER_ONLY=on \
  npx tsx scripts/v4_shadow.ts "$CFG" >/dev/null 2>&1 || { echo "❌ shadow не відпрацював"; exit 1; }
python3 scripts/v4_reliability_report.py "$TAG"
echo
echo "→ Порівняти з baseline:"
echo "   python3 scripts/v4_reliability_compare.py docs/V4_RELIABILITY_baseline_2026-07-13.json docs/V4_RELIABILITY_$TAG.json"
