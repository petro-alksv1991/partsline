import { NextResponse } from 'next/server';
import { OrderStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(order);
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const { status } = await req.json();
  if (!Object.values(OrderStatus).includes(status)) {
    return NextResponse.json({ error: 'Bad status' }, { status: 400 });
  }
  const updated = await prisma.order.update({ where: { id }, data: { status } });
  return NextResponse.json(updated);
}