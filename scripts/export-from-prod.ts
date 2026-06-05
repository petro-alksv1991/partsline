/**
 * Export production data from DigitalOcean to JSON files
 * This script connects to the production database and exports:
 * - Categories
 * - Products
 * - ProductImages
 *
 * Usage: DATABASE_URL="postgresql://..." npx tsx scripts/export-from-prod.ts
 */

import { PrismaClient } from '@prisma/client';
import { writeFileSync } from 'fs';
import { join } from 'path';

// Use environment variable for database URL
const prisma = new PrismaClient();

async function main() {
  console.log('🔄 Connecting to production database...');

  try {
    // Test connection
    await prisma.$connect();
    console.log('✅ Connected to production database');

    // Export Categories
    console.log('\n📁 Exporting categories...');
    const categories = await prisma.category.findMany({
      orderBy: { sort: 'asc' },
    });
    console.log(`✅ Found ${categories.length} categories`);

    // Export Products
    console.log('\n📦 Exporting products...');
    const products = await prisma.product.findMany({
      include: {
        images: true,
      },
      orderBy: { id: 'asc' },
    });
    console.log(`✅ Found ${products.length} products`);

    // Save to JSON files
    const dataDir = join(process.cwd(), 'scripts', 'exported-data');
    const categoriesPath = join(dataDir, 'categories.json');
    const productsPath = join(dataDir, 'products.json');

    console.log('\n💾 Writing data to files...');
    writeFileSync(categoriesPath, JSON.stringify(categories, null, 2));
    writeFileSync(productsPath, JSON.stringify(products, null, 2));

    console.log(`✅ Categories saved to: ${categoriesPath}`);
    console.log(`✅ Products saved to: ${productsPath}`);

    // Summary
    console.log('\n📊 Export Summary:');
    console.log(`   - ${categories.length} categories`);
    console.log(`   - ${products.length} products`);
    const totalImages = products.reduce((sum, p) => sum + p.images.length, 0);
    console.log(`   - ${totalImages} product images`);

    console.log('\n🎉 Export completed successfully!');
  } catch (error) {
    console.error('\n❌ Export failed:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
