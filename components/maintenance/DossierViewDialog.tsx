'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { DossierMaintenanceWithWorks } from '@/types/dossier.type';
import { getDossierById } from '@/actions/admin/dossier.action';
import { useModal } from '@/context/ModalContext';
import {
  DataTable,
  type DataTableColumn,
} from '@/components/common/DataTable';
import { DateTimeUtils } from '@/utils/common/date-time.utils';

type DossierViewContentProps = {
  dossierId: number;
};

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_1fr] gap-x-3 gap-y-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function formatMileage(mileage: number) {
  return `${mileage.toLocaleString('uk-UA')} км`;
}

const maintenanceColumns: DataTableColumn<DossierMaintenanceWithWorks>[] = [
  {
    header: 'Дата, час',
    cell: (m) => DateTimeUtils.formatDate(m.performedAt),
  },
  {
    header: 'Пробіг',
    cellClassName: 'text-right',
    headerClassName: 'text-right w-32',
    cell: (m) => formatMileage(m.mileage),
  },
];

export function DossierViewContent({ dossierId }: DossierViewContentProps) {
  const [maintenances, setMaintenances] = useState<DossierMaintenanceWithWorks[]>(
    [],
  );
  const [dossierInfo, setDossierInfo] = useState<{
    carBrand: string;
    carNumber: string;
    phone: string;
    email: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setMaintenances([]);
    setDossierInfo(null);

    getDossierById(dossierId).then((data) => {
      if (cancelled) return;

      if (data) {
        setDossierInfo({
          carBrand: data.carBrand,
          carNumber: data.carNumber,
          phone: data.phone,
          email: data.email,
        });
        setMaintenances(data.maintenances);
      }

      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [dossierId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }

  if (!dossierInfo) {
    return <p className="py-4 text-sm text-muted-foreground">Досьє не знайдено</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <DetailRow label="Марка" value={dossierInfo.carBrand || '—'} />
        <DetailRow label="Номер авто" value={dossierInfo.carNumber} />
        <DetailRow label="Телефон" value={dossierInfo.phone} />
        <DetailRow label="Email" value={dossierInfo.email ?? '—'} />
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Проведені роботи</p>
        <DataTable
          columns={maintenanceColumns}
          data={maintenances}
          emptyMessage="Робіт поки немає"
          getRowKey={(m) => m.id}
        />
      </div>
    </div>
  );
}

export function useDossierViewModal() {
  const { openModal } = useModal();

  return (dossier: { id: number; carBrand: string; carNumber: string }) => {
    openModal(<DossierViewContent dossierId={dossier.id} />, {
      title: `Досьє — ${[dossier.carBrand, dossier.carNumber].filter(Boolean).join(' ')}`,
      className: 'sm:max-w-2xl',
    });
  };
}
