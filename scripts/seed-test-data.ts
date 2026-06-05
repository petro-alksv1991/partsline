/**
 * Script de génération de données de test réalistes
 * Génère des produits, catégories, utilisateurs, et commandes
 * pour tester l'application en local sans toucher à la prod.
 */

import { PrismaClient } from '@prisma/client';

// Créer un client Prisma standard pour le seeding
const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Début du seeding...');

  // 1. Créer des catégories
  console.log('📁 Création des catégories...');

  const categories = await Promise.all([
    prisma.category.create({
      data: {
        name: 'Freinage',
        slug: 'freinage',
        showOnHome: true,
        sort: 1,
      },
    }),
    prisma.category.create({
      data: {
        name: 'Filtration',
        slug: 'filtration',
        showOnHome: true,
        sort: 2,
      },
    }),
    prisma.category.create({
      data: {
        name: 'Échappement',
        slug: 'echappement',
        showOnHome: true,
        sort: 3,
      },
    }),
    prisma.category.create({
      data: {
        name: 'Suspension',
        slug: 'suspension',
        showOnHome: true,
        sort: 4,
      },
    }),
    prisma.category.create({
      data: {
        name: 'Huiles & Lubrifiants',
        slug: 'huiles-lubrifiants',
        showOnHome: false,
        sort: 5,
      },
    }),
    prisma.category.create({
      data: {
        name: 'Électricité',
        slug: 'electricite',
        showOnHome: false,
        sort: 6,
      },
    }),
  ]);

  console.log(`✅ ${categories.length} catégories créées`);

  // 2. Créer des produits réalistes
  console.log('📦 Création des produits...');

  const products = [
    // Freinage
    {
      sku: 'FT00421',
      slug: 'resistance-pulseur-air-habitacle-ft00421',
      title: 'Résistance, pulseur d\'air habitacle',
      description: 'Résistance de ventilation pour Renault Twingo II',
      price: 42.50,
      quantityStore: 3,
      quantityStock: 8,
      categoryId: categories[0].id,
      isActive: true,
    },
    {
      sku: 'BP1234',
      slug: 'plaquettes-frein-avant-bp1234',
      title: 'Plaquettes de frein avant',
      description: 'Jeu de plaquettes de frein avant compatibles Renault',
      price: 35.90,
      quantityStore: 5,
      quantityStock: 12,
      categoryId: categories[0].id,
      isActive: true,
    },
    {
      sku: 'BD5678',
      slug: 'disques-frein-avant-bd5678',
      title: 'Disques de frein avant (paire)',
      description: 'Paire de disques de frein ventilés',
      price: 89.00,
      quantityStore: 2,
      quantityStock: 6,
      categoryId: categories[0].id,
      isActive: true,
    },
    // Filtration
    {
      sku: 'FL9876',
      slug: 'filtre-huile-fl9876',
      title: 'Filtre à huile',
      description: 'Filtre à huile pour moteurs essence et diesel',
      price: 12.50,
      quantityStore: 15,
      quantityStock: 50,
      categoryId: categories[1].id,
      isActive: true,
    },
    {
      sku: 'FA5432',
      slug: 'filtre-air-fa5432',
      title: 'Filtre à air',
      description: 'Filtre à air habitacle avec charbon actif',
      price: 18.90,
      quantityStore: 8,
      quantityStock: 25,
      categoryId: categories[1].id,
      isActive: true,
    },
    {
      sku: 'FC2468',
      slug: 'filtre-carburant-fc2468',
      title: 'Filtre à carburant',
      description: 'Filtre à carburant diesel',
      price: 22.00,
      quantityStore: 4,
      quantityStock: 10,
      categoryId: categories[1].id,
      isActive: true,
    },
    // Échappement
    {
      sku: 'EX1357',
      slug: 'silencieux-arriere-ex1357',
      title: 'Silencieux arrière',
      description: 'Pot d\'échappement arrière en acier inoxydable',
      price: 145.00,
      quantityStore: 1,
      quantityStock: 3,
      categoryId: categories[2].id,
      isActive: true,
    },
    {
      sku: 'EC2461',
      slug: 'collecteur-echappement-ec2461',
      title: 'Collecteur d\'échappement',
      description: 'Collecteur d\'échappement pour moteurs 1.2L',
      price: 210.00,
      quantityStore: 0,
      quantityStock: 2,
      categoryId: categories[2].id,
      isActive: true,
    },
    // Suspension
    {
      sku: 'AM8642',
      slug: 'amortisseur-avant-am8642',
      title: 'Amortisseur avant',
      description: 'Amortisseur hydraulique avant gauche/droit',
      price: 67.50,
      quantityStore: 4,
      quantityStock: 8,
      categoryId: categories[3].id,
      isActive: true,
    },
    {
      sku: 'RS7531',
      slug: 'ressort-suspension-rs7531',
      title: 'Ressort de suspension',
      description: 'Ressort hélicoïdal pour suspension avant',
      price: 45.00,
      quantityStore: 3,
      quantityStock: 7,
      categoryId: categories[3].id,
      isActive: true,
    },
    // Huiles
    {
      sku: 'OL5000',
      slug: 'huile-moteur-5w30-ol5000',
      title: 'Huile moteur 5W30 - 5L',
      description: 'Huile moteur synthétique 5W30, bidon de 5 litres',
      price: 38.90,
      quantityStore: 12,
      quantityStock: 30,
      categoryId: categories[4].id,
      isActive: true,
    },
    {
      sku: 'OL1040',
      slug: 'huile-moteur-10w40-ol1040',
      title: 'Huile moteur 10W40 - 5L',
      description: 'Huile moteur semi-synthétique 10W40',
      price: 29.90,
      quantityStore: 8,
      quantityStock: 20,
      categoryId: categories[4].id,
      isActive: true,
    },
    // Électricité
    {
      sku: 'BT7200',
      slug: 'batterie-12v-72ah-bt7200',
      title: 'Batterie 12V 72Ah',
      description: 'Batterie de démarrage 12V 72Ah 680A',
      price: 89.90,
      quantityStore: 3,
      quantityStock: 8,
      categoryId: categories[5].id,
      isActive: true,
    },
    {
      sku: 'AL9900',
      slug: 'alternateur-90a-al9900',
      title: 'Alternateur 90A',
      description: 'Alternateur reconditionné 90A avec consigne',
      price: 145.00,
      quantityStore: 1,
      quantityStock: 3,
      categoryId: categories[5].id,
      isActive: true,
    },
  ];

  for (const productData of products) {
    await prisma.product.create({ data: productData });
  }

  console.log(`✅ ${products.length} produits créés`);

  // 3. Créer un utilisateur de test
  console.log('👤 Création d\'utilisateur de test...');

  const testUser = await prisma.user.create({
    data: {
      email: 'test@partsline.fr',
      passwordHash: '$2a$10$abcdefghijklmnopqrstuvwxyz123456', // Hash fictif
      firstName: 'Jean',
      lastName: 'Dupont',
      phone: '+33612345678',
      companyName: 'Garage Dupont',
      vatNumber: 'FR12345678901',
      role: 'USER',
      verified: true,
      addresses: {
        create: {
          street: 'Rue de la République',
          house: 42,
          zip: '75001',
          city: 'Paris',
          country: 'FR',
          isDefault: true,
        },
      },
    },
  });

  console.log(`✅ Utilisateur créé: ${testUser.email}`);

  // 4. Créer quelques commandes de test
  console.log('🛒 Création de commandes de test...');

  await prisma.order.create({
    data: {
      customerName: 'Jean Dupont',
      customerEmail: 'test@partsline.fr',
      customerPhone: '+33612345678',
      customerStreet: 'Rue de la République',
      customerHouse: 42,
      customerZip: '75001',
      customerCity: 'Paris',
      customerCountry: 'FR',
      totalGross: 126.40,
      totalNet: 105.33,
      deliveryPrice: 0,
      status: 'COMPLETED',
      paymentStatus: 'PAID',
      paymentMethod: 'CARD',
      userId: testUser.id,
      items: {
        create: [
          {
            title: 'Résistance, pulseur d\'air habitacle',
            price: 42.50,
            qty: 2,
            productId: (await prisma.product.findFirst({ where: { sku: 'FT00421' } }))?.id,
          },
          {
            title: 'Filtre à huile',
            price: 12.50,
            qty: 3,
            productId: (await prisma.product.findFirst({ where: { sku: 'FL9876' } }))?.id,
          },
        ],
      },
    },
  });

  await prisma.order.create({
    data: {
      customerName: 'Marie Martin',
      customerEmail: 'marie@example.com',
      customerPhone: '+33687654321',
      customerStreet: 'Avenue des Champs',
      customerHouse: 15,
      customerZip: '69001',
      customerCity: 'Lyon',
      customerCountry: 'FR',
      totalGross: 89.00,
      totalNet: 74.17,
      deliveryPrice: 0,
      status: 'PROCESSING',
      paymentStatus: 'PAID',
      paymentMethod: 'COD',
      items: {
        create: [
          {
            title: 'Disques de frein avant (paire)',
            price: 89.00,
            qty: 1,
            productId: (await prisma.product.findFirst({ where: { sku: 'BD5678' } }))?.id,
          },
        ],
      },
    },
  });

  console.log('✅ 2 commandes créées');

  // 5. Créer des informations de contact
  console.log('📞 Création des informations de contact...');

  await prisma.contactInfo.create({
    data: {
      title: 'Garage Partsline',
      subtitle: 'Pièces auto neuves et d\'occasion',
      phone: '+33123456789',
      email: 'contact@partsline.fr',
    },
  });

  console.log('✅ Informations de contact créées');

  console.log('\n🎉 Seeding terminé avec succès !');
  console.log('\n📊 Résumé:');
  console.log(`   - ${categories.length} catégories`);
  console.log(`   - ${products.length} produits (avec stock)`);
  console.log(`   - 1 utilisateur de test`);
  console.log(`   - 2 commandes`);
  console.log(`   - 1 fiche de contact`);
  console.log('\n💡 Vous pouvez maintenant tester:');
  console.log('   - Recherche par plaque: AA-229-TQ (retournera FT00421 en stock)');
  console.log('   - Connexion: test@partsline.fr');
  console.log('   - Navigation dans les catégories');
  console.log('   - Ajout au panier et commande\n');
}

main()
  .catch((e) => {
    console.error('❌ Erreur lors du seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
