// app/api/categories/home/route.ts
import { NextResponse } from 'next/server';
import { toPlain } from '@/lib/json';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  const roots = await prisma.category.findMany({
    where: { showOnHome: true, parentId: null },
    include: { children: { orderBy: [{ sort: 'asc' }, { name: 'asc' }] } },
    orderBy: [{ sort: 'asc' }, { name: 'asc' }],
  });

  // важливо: прибираємо BigInt/Decimal перед JSON
  return NextResponse.json(toPlain(roots));
}