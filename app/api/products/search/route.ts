// app/api/products/search/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const qRaw = searchParams.get('q') ?? '';
  const q = qRaw.trim();

  if (!q) return NextResponse.json([]);

  // якщо ввели чисто цифри — спробуємо ще й за id
  const idFilter =
    /^\d+$/.test(q) ? [{ id: Number(q) }] : [];

  const products = await prisma.product.findMany({
    where: {
      OR: [
        ...idFilter,
        { title:     { contains: q, mode: 'insensitive' } },
        { code:      { contains: q, mode: 'insensitive' } },
        { crossCode: { contains: q, mode: 'insensitive' } },
        { sku:       { contains: q, mode: 'insensitive' } }, // якщо є sku
      ],
    },
    orderBy: [{ title: 'asc' }],
    take: 50,
  });

  return NextResponse.json(products);
}