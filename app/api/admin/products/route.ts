import { normalizePartCode } from '@/lib/normalize';
import { prisma } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {

  const body = await req.json();

  const productData: any = body;

  await prisma.product.create({
    data: productData,
  });

  return NextResponse.json({ ok: true }); 
}
