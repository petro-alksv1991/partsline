'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { deleteAttributeTerm, type AttributeDetail, type AttributeTermItem } from '@/actions/admin/attribute.action';
import { useAttributeEditModal } from '@/components/admin/attributes/AttributeFormDialog';
import { AttributeTermForm, useAttributeTermEditModal } from '@/components/admin/attributes/AttributeTermForm';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { DeleteAction, EditAction, RowActions } from '@/components/admin/RowActions';
import { DataTable, type DataTableColumn } from '@/components/common/DataTable';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';

export default function AttributeTermsEditor({ attribute }: { attribute: AttributeDetail }) {
  const router = useRouter();
  const [pendingDelete, setPendingDelete] = useState<AttributeTermItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const refresh = () => router.refresh();
  const openEditAttribute = useAttributeEditModal(refresh);
  const openEditTerm = useAttributeTermEditModal(attribute.id, refresh);

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    const result = await deleteAttributeTerm(attribute.id, pendingDelete.id);
    setDeleting(false);
    if (await handleAdminActionResult(result)) return;
    if (result?.status === Status.ERROR) {
      toast.error(result.message);
      return;
    }
    toast.success(result?.message ?? 'Значення видалено');
    setPendingDelete(null);
    refresh();
  };

  const columns: DataTableColumn<AttributeTermItem>[] = [
    {
      header: 'Значення',
      cell: (term) => (
        <div className="flex flex-col gap-0.5">
          <span>{term.name}</span>
          <span className="text-xs text-muted-foreground">{term.slug}</span>
        </div>
      ),
    },
    {
      header: '',
      headerClassName: 'w-px',
      cellClassName: 'text-right',
      cell: (term) => (
        <RowActions>
          <EditAction onClick={() => openEditTerm(term)} />
          <DeleteAction onClick={() => setPendingDelete(term)} disabled={deleting && pendingDelete?.id === term.id} />
        </RowActions>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">{attribute.name}</h1>
          <p className="text-sm text-muted-foreground">
            {attribute.slug}
            {' · '}
            {attribute.productCount} товарів
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" variant="outline" onClick={() => openEditAttribute(attribute)}>
            Редагувати фільтр
          </Button>
          <Link
            href="/admin/attributes"
            className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-muted"
          >
            ← До фільтрів
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Додати значення</CardTitle>
          <CardDescription>Ці значення можна буде позначити на товарах.</CardDescription>
        </CardHeader>
        <CardContent>
          <AttributeTermForm attributeId={attribute.id} onSuccess={refresh} />
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        data={attribute.terms}
        emptyMessage="Поки немає значень"
        getRowKey={(term) => term.id}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDelete(null);
        }}
        title="Видалити значення?"
        description={
          pendingDelete
            ? `«${pendingDelete.name}» зникне з усіх товарів, де воно позначене.`
            : undefined
        }
        confirmLabel="Видалити"
        pending={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
