#!/bin/bash

# Sync production database from DigitalOcean to local Docker
# This script:
# 1. Exports data from DigitalOcean PostgreSQL
# 2. Clears local Docker database
# 3. Imports production data into local database

set -e  # Exit on error

echo "🚀 Starting production → local database sync..."

# ─── Configuration ────────────────────────────────────────────────────────────

# DigitalOcean Production Database — secrets via env (jamais en dur). Exporte PROD_PASS avant de lancer :
#   export PROD_PASS='<mot_de_passe_DO>'   (voir .env.example / 1Password)
PROD_HOST="${PROD_HOST:-partsline-db-do-user-33885932-0.j.db.ondigitalocean.com}"
PROD_PORT="${PROD_PORT:-25060}"
PROD_USER="${PROD_USER:-doadmin}"
PROD_PASS="${PROD_PASS:?PROD_PASS non défini — exporte le mot de passe DB prod avant de lancer}"
PROD_DB="${PROD_DB:-defaultdb}"

# Local Docker Database
LOCAL_HOST="localhost"
LOCAL_PORT="5432"
LOCAL_USER="partsline"
LOCAL_PASS="partsline"
LOCAL_DB="partsline"

# Output directory
OUTPUT_DIR="scripts/exported-data"
DUMP_FILE="$OUTPUT_DIR/prod-dump.sql"

# ─── Step 1: Export from DigitalOcean ────────────────────────────────────────

echo ""
echo "📥 Step 1: Exporting data from DigitalOcean production..."

# Create output directory if it doesn't exist
mkdir -p "$OUTPUT_DIR"

# Export tables using COPY command (CSV format)
CATEGORIES_FILE="$OUTPUT_DIR/categories.csv"
PRODUCTS_FILE="$OUTPUT_DIR/products.csv"
IMAGES_FILE="$OUTPUT_DIR/images.csv"

echo "   Exporting categories..."
PGPASSWORD="$PROD_PASS" psql \
  -h "$PROD_HOST" \
  -p "$PROD_PORT" \
  -U "$PROD_USER" \
  -d "$PROD_DB" \
  -c "COPY \"Category\" TO STDOUT WITH (FORMAT CSV, HEADER true)" \
  > "$CATEGORIES_FILE"

echo "   Exporting products..."
PGPASSWORD="$PROD_PASS" psql \
  -h "$PROD_HOST" \
  -p "$PROD_PORT" \
  -U "$PROD_USER" \
  -d "$PROD_DB" \
  -c "COPY \"Product\" TO STDOUT WITH (FORMAT CSV, HEADER true)" \
  > "$PRODUCTS_FILE"

echo "   Exporting product images..."
PGPASSWORD="$PROD_PASS" psql \
  -h "$PROD_HOST" \
  -p "$PROD_PORT" \
  -U "$PROD_USER" \
  -d "$PROD_DB" \
  -c "COPY \"ProductImage\" TO STDOUT WITH (FORMAT CSV, HEADER true)" \
  > "$IMAGES_FILE"

echo "✅ Export completed"

# Show file sizes
CAT_SIZE=$(du -h "$CATEGORIES_FILE" | cut -f1)
PROD_SIZE=$(du -h "$PRODUCTS_FILE" | cut -f1)
IMG_SIZE=$(du -h "$IMAGES_FILE" | cut -f1)
echo "   Categories: $CAT_SIZE"
echo "   Products: $PROD_SIZE"
echo "   Images: $IMG_SIZE"

# ─── Step 2: Clear local database tables ─────────────────────────────────────

echo ""
echo "🗑️  Step 2: Clearing local database tables..."

PGPASSWORD="$LOCAL_PASS" psql \
  -h "$LOCAL_HOST" \
  -p "$LOCAL_PORT" \
  -U "$LOCAL_USER" \
  -d "$LOCAL_DB" \
  -c 'TRUNCATE TABLE "ProductImage", "Product", "Category" RESTART IDENTITY CASCADE;'

echo "✅ Local tables cleared"

# ─── Step 3: Import into local database ──────────────────────────────────────

echo ""
echo "📤 Step 3: Importing data into local Docker database..."

echo "   Importing categories..."
PGPASSWORD="$LOCAL_PASS" psql \
  -h "$LOCAL_HOST" \
  -p "$LOCAL_PORT" \
  -U "$LOCAL_USER" \
  -d "$LOCAL_DB" \
  -c "COPY \"Category\" FROM STDIN WITH (FORMAT CSV, HEADER true)" \
  < "$CATEGORIES_FILE"

echo "   Importing products..."
PGPASSWORD="$LOCAL_PASS" psql \
  -h "$LOCAL_HOST" \
  -p "$LOCAL_PORT" \
  -U "$LOCAL_USER" \
  -d "$LOCAL_DB" \
  -c "COPY \"Product\" FROM STDIN WITH (FORMAT CSV, HEADER true)" \
  < "$PRODUCTS_FILE"

echo "   Importing product images..."
PGPASSWORD="$LOCAL_PASS" psql \
  -h "$LOCAL_HOST" \
  -p "$LOCAL_PORT" \
  -U "$LOCAL_USER" \
  -d "$LOCAL_DB" \
  -c "COPY \"ProductImage\" FROM STDIN WITH (FORMAT CSV, HEADER true)" \
  < "$IMAGES_FILE"

echo "✅ Import completed"

# ─── Step 4: Verify import ───────────────────────────────────────────────────

echo ""
echo "🔍 Step 4: Verifying import..."

CATEGORY_COUNT=$(PGPASSWORD="$LOCAL_PASS" psql \
  -h "$LOCAL_HOST" \
  -p "$LOCAL_PORT" \
  -U "$LOCAL_USER" \
  -d "$LOCAL_DB" \
  -t -A -c 'SELECT COUNT(*) FROM "Category";')

PRODUCT_COUNT=$(PGPASSWORD="$LOCAL_PASS" psql \
  -h "$LOCAL_HOST" \
  -p "$LOCAL_PORT" \
  -U "$LOCAL_USER" \
  -d "$LOCAL_DB" \
  -t -A -c 'SELECT COUNT(*) FROM "Product";')

IMAGE_COUNT=$(PGPASSWORD="$LOCAL_PASS" psql \
  -h "$LOCAL_HOST" \
  -p "$LOCAL_PORT" \
  -U "$LOCAL_USER" \
  -d "$LOCAL_DB" \
  -t -A -c 'SELECT COUNT(*) FROM "ProductImage";')

echo "✅ Verification complete:"
echo "   - Categories: $CATEGORY_COUNT"
echo "   - Products: $PRODUCT_COUNT"
echo "   - Images: $IMAGE_COUNT"

# ─── Step 5: Cleanup (optional) ───────────────────────────────────────────────

echo ""
read -p "🧹 Delete export files? (y/N) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
  rm "$CATEGORIES_FILE" "$PRODUCTS_FILE" "$IMAGES_FILE"
  echo "✅ Export files deleted"
else
  echo "📁 Export files kept in: $OUTPUT_DIR"
fi

echo ""
echo "🎉 Database sync completed successfully!"
echo ""
echo "💡 You can now use your local database with production data."
echo "   Run 'npx prisma studio' to explore the data."
