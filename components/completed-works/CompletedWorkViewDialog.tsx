'use client';

import { useEffect, useState } from 'react';
import { Loader2, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getRepairOrderById } from '@/actions/admin/repair-order.actions';
import type { RepairOrderWithParts } from '@/types/repair-order.type';
import { useModal } from '@/context/ModalContext';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PriceUtils } from '@/utils/common/price.utils';
import { printCompletedWork } from '@/utils/completed-works/completed-work-print.utils';

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_1fr] gap-x-3 gap-y-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium whitespace-pre-wrap">{value}</span>
    </div>
  );
}

export function CompletedWorkViewContent({ orderId }: { orderId: number }) {
  const [order, setOrder] = useState<RepairOrderWithParts | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setOrder(null);

    getRepairOrderById(orderId).then((data) => {
      if (!cancelled) {
        setOrder(data);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [orderId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }

  if (!order) {
    return <p className="py-4 text-sm text-muted-foreground">Кошторис не знайдено</p>;
  }

  const totalAmount = order.parts.reduce(
    (sum, part) =>
      sum + PriceUtils.convertDecimalToNumber(part.price) * part.qty,
    0,
  );

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <DetailRow label="Номер авто" value={order.carNumber} />
        <DetailRow label="Клієнт" value={order.name} />
        <DetailRow label="Контакти" value={order.phone} />
        <DetailRow label="Коментарі" value={order.comment?.trim() || '—'} />
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Запчастини</p>
        {order.parts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Запчастин немає</p>
        ) : (
          <div className="overflow-hidden rounded-md border">
            <div className="max-h-60 overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-gray-50">
                  <TableRow>
                    <TableHead>Назва</TableHead>
                    <TableHead className="w-24 text-right">Ціна</TableHead>
                    <TableHead className="w-20 text-right">К-сть</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {order.parts.map((part) => (
                    <TableRow key={part.id}>
                      <TableCell>{part.title}</TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {PriceUtils.formatPrice(
                          PriceUtils.convertDecimalToNumber(part.price),
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{part.qty}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/30 px-4 py-3">
              <span className="text-sm text-muted-foreground">Загальна сума:</span>
              <span className="text-sm font-semibold tabular-nums">
                {PriceUtils.formatPrice(totalAmount)}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          onClick={() => printCompletedWork(order, totalAmount)}
        >
          <Printer />
          Друк
        </Button>
      </div>
    </div>
  );
}

export function useCompletedWorkViewModal() {
  const { openModal } = useModal();

  return (orderId: number) => {
    openModal(<CompletedWorkViewContent orderId={orderId} />, {
      title: `Кошторис #${orderId}`,
      className: 'sm:max-w-lg',
    });
  };
}
