// app/admin/categories/bootstrap/route.ts
import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';

export async function POST() {

  const demo = [
    {
      name: 'Фільтрація',
      slug: 'filtratsiya',
      image: '/images/categories/filtratsiya.jpg',
      showOnHome: true,
      sort: 10,
    },
    {
      name: 'Гальмівна система',
      slug: 'galmivna-systema',
      image: '/images/categories/galmivna.jpg',
      showOnHome: true,
      sort: 20,
    },
    {
      name: 'Оливи та рідини',
      slug: 'olyvy-ridyny',
      image: '/images/categories/olyvy.jpg',
      showOnHome: true,
      sort: 30,
    },
    {
      name: 'Електрика',
      slug: 'elektryka',
      image: '/images/categories/elektryka.jpg',
      showOnHome: true,
      sort: 40,
    },
  ];

  const created: any[] = [];
  for (const cat of demo) {
    const row = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        image: cat.image,
        showOnHome: cat.showOnHome,
        sort: cat.sort,
      },
      create: cat,
    });
    created.push(row);
  }

  return NextResponse.json({ ok: true, count: created.length });
}