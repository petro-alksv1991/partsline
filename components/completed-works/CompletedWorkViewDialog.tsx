'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { getRepairOrderById } from '@/actions/admin/repair-order.actions';
import type { RepairOrderWithParts } from '@/types/repair-order.type';
import { Button } from '@/components/ui/button';
import { useModal } from '@/context/ModalContext';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type CompletedWorkViewDialogProps = {
  orderId: number;
};

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_1fr] gap-x-3 gap-y-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function CompletedWorkViewContent({ orderId }: { orderId: number }) {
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

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <DetailRow label="Номер авто" value={order.carNumber} />
        <DetailRow label="Клієнт" value={order.name} />
        <DetailRow label="Контакти" value={order.phone} />
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Запчастини</p>
        {order.parts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Запчастин немає</p>
        ) : (
          <div className="max-h-60 overflow-y-auto rounded-md border">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-gray-50">
                <TableRow>
                  <TableHead>Назва</TableHead>
                  <TableHead className="w-20 text-right">К-сть</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.parts.map((part) => (
                  <TableRow key={part.id}>
                    <TableCell>{part.title}</TableCell>
                    <TableCell className="text-right">{part.qty}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}

export function CompletedWorkViewDialog({ orderId }: CompletedWorkViewDialogProps) {
  const { openModal } = useModal();

  const handleOpen = () => {
    openModal(<CompletedWorkViewContent orderId={orderId} />, {
      title: `Кошторис #${orderId}`,
      className: 'sm:max-w-lg',
    });
  };

  return (
    <Button variant="outline" size="sm" type="button" onClick={handleOpen}>
      Переглянути
    </Button>
  );
}
