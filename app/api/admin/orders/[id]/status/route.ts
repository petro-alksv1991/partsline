import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from './../../../../../../lib/auth';
import { OrderStatus } from '@prisma/client';
import logger from '@/lib/logger';

export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const log = logger.child({ handler: 'PATCH /api/admin/orders/[id]/status' });
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      log.error({ error: 'Unauthorized', params: { id: params.id } }, 'Auth failed');
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const status = body?.status as OrderStatus | undefined;
    const id = Number(params.id);

    log.info({ params: { id, status } }, 'Update order status (admin)');

    if (!status || !Object.values(OrderStatus).includes(status)) {
      log.error({ error: 'Invalid status', params: { id, status } }, 'Validation failed');
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const updated = await prisma.order.update({
      where: { id },
      data: { status },
      select: { id: true, status: true },
    });

    log.info({ result: { orderId: updated.id, status: updated.status } }, 'Order status updated (admin)');
    return NextResponse.json(updated);
  } catch (e: any) {
    log.error({ error: e?.message || 'Server error', params: { id: params.id } }, 'Update order status failed');
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
