import { NextResponse } from 'next/server';
import { OrderStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const log = logger.child({ handler: 'GET /api/orders/[id]' });
  const id = Number(params.id);
  log.info({ params: { id } }, 'Get order');
  const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) {
    log.error({ error: 'Not found', params: { id } }, 'Order not found');
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  log.info({ result: { orderId: order.id, status: order.status } }, 'Order fetched');
  return NextResponse.json(order);
}

export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const log = logger.child({ handler: 'PATCH /api/orders/[id]' });
  const id = Number(params.id);
  try {
    const { status } = await req.json();
    log.info({ params: { id, status } }, 'Update order status');
    if (!Object.values(OrderStatus).includes(status)) {
      log.error({ error: 'Invalid status', params: { id, status } }, 'Validation failed');
      return NextResponse.json({ error: 'Bad status' }, { status: 400 });
    }
    const updated = await prisma.order.update({ where: { id }, data: { status } });
    log.info({ result: { orderId: updated.id, status: updated.status } }, 'Order status updated');
    return NextResponse.json(updated);
  } catch (e: any) {
    log.error({ error: e?.message, params: { id } }, 'Update order status failed');
    throw e;
  }
}
