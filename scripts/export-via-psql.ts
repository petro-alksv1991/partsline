/**
 * Export production data using psql COPY command
 * Exports data in CSV format for easy import
 */

import { execSync } from 'child_process';
import { writeFileSync } from 'fs';
import { join } from 'path';

// Secrets & connexion via env (jamais en dur). Exporte-les avant de lancer (voir .env.example) :
//   PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE  — ou PGPASSWORD seul (le reste a un défaut non secret).
const DB_HOST = process.env.PGHOST ?? 'partsline-db-do-user-33885932-0.j.db.ondigitalocean.com';
const DB_PORT = process.env.PGPORT ?? '25060';
const DB_USER = process.env.PGUSER ?? 'doadmin';
const DB_PASS = process.env.PGPASSWORD ?? '';
const DB_NAME = process.env.PGDATABASE ?? 'defaultdb';

const OUTPUT_DIR = join(process.cwd(), 'scripts', 'exported-data');

function runPsqlQuery(query: string, outputFile?: string): string {
  const env = {
    ...process.env,
    PGPASSWORD: DB_PASS,
    PGSSLMODE: 'require',
  };

  const cmd = outputFile
    ? `psql -h ${DB_HOST} -p ${DB_PORT} -U ${DB_USER} -d ${DB_NAME} -c "${query}" -o ${outputFile}`
    : `psql -h ${DB_HOST} -p ${DB_PORT} -U ${DB_USER} -d ${DB_NAME} -c "${query}" -t -A`;

  return execSync(cmd, { env, encoding: 'utf-8' });
}

async function main() {
  console.log('🔄 Exporting production data...\n');

  // 1. Export Categories
  console.log('📁 Exporting categories...');
  const categoriesFile = join(OUTPUT_DIR, 'categories.sql');
  runPsqlQuery(
    `COPY (SELECT * FROM "Category" ORDER BY sort ASC) TO STDOUT WITH (FORMAT CSV, HEADER true, QUOTE '"')`,
    categoriesFile
  );
  const catCount = runPsqlQuery('SELECT COUNT(*) FROM "Category"').trim();
  console.log(`✅ Exported ${catCount} categories`);

  // 2. Export Products
  console.log('\n📦 Exporting products...');
  const productsFile = join(OUTPUT_DIR, 'products.sql');
  runPsqlQuery(
    `COPY (SELECT * FROM "Product" ORDER BY id ASC) TO STDOUT WITH (FORMAT CSV, HEADER true, QUOTE '"')`,
    productsFile
  );
  const prodCount = runPsqlQuery('SELECT COUNT(*) FROM "Product"').trim();
  console.log(`✅ Exported ${prodCount} products`);

  // 3. Export ProductImages
  console.log('\n🖼️  Exporting product images...');
  const imagesFile = join(OUTPUT_DIR, 'product_images.sql');
  runPsqlQuery(
    `COPY (SELECT * FROM "ProductImage" ORDER BY "productId", position ASC) TO STDOUT WITH (FORMAT CSV, HEADER true, QUOTE '"')`,
    imagesFile
  );
  const imgCount = runPsqlQuery('SELECT COUNT(*) FROM "ProductImage"').trim();
  console.log(`✅ Exported ${imgCount} product images`);

  console.log('\n📊 Export Summary:');
  console.log(`   - ${catCount} categories → ${categoriesFile}`);
  console.log(`   - ${prodCount} products → ${productsFile}`);
  console.log(`   - ${imgCount} images → ${imagesFile}`);

  console.log('\n🎉 Export completed successfully!');
}

main().catch((e) => {
  console.error('❌ Export failed:', e.message);
  process.exit(1);
});
