'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  deleteAttribute,
  getAttributesPage,
  type AttributeListItem,
  type AttributesPageData,
} from '@/actions/admin/attribute.action';
import {
  useAttributeCreateModal,
  useAttributeEditModal,
} from '@/components/admin/attributes/AttributeFormDialog';
import AttributesTable from '@/components/admin/attributes/AttributesTable';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import type { DataTablePagination } from '@/components/common/DataTable';
import PageLayout from '@/components/common/layout/PageLayout';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';

export default function AttributesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const search = searchParams.get('search')?.trim() ?? '';

  const [data, setData] = useState<AttributesPageData | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AttributeListItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = () => getAttributesPage(page, search).then(setData);
  const openCreate = useAttributeCreateModal(loadData);
  const openEdit = useAttributeEditModal(loadData);

  useEffect(() => {
    loadData();
  }, [page, search]);

  const pushSearch = (value: string) => {
    const params = new URLSearchParams();
    if (value.trim()) params.set('search', value.trim());
    const qs = params.toString();
    router.push(`/admin/attributes${qs ? `?${qs}` : ''}`);
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    const result = await deleteAttribute(pendingDelete.id);
    setDeleting(false);
    if (await handleAdminActionResult(result)) return;
    if (result?.status === Status.ERROR) {
      toast.error(result.message);
      return;
    }
    toast.success(result?.message ?? 'Фільтр видалено');
    setPendingDelete(null);
    loadData();
  };

  const pagination: DataTablePagination | undefined = data
    ? {
        page,
        totalPages: data.totalPages,
        total: data.total,
        pageSize: data.pageSize,
        pageHref: (p) => {
          const params = new URLSearchParams();
          if (p > 1) params.set('page', String(p));
          if (search) params.set('search', search);
          const qs = params.toString();
          return `/admin/attributes${qs ? `?${qs}` : ''}`;
        },
      }
    : undefined;

  const deleteDescription = pendingDelete
    ? pendingDelete.productCount > 0
      ? `Фільтр «${pendingDelete.name}» використовується в ${pendingDelete.productCount} товарах. Його буде знято з них разом з усіма значеннями.`
      : `Фільтр «${pendingDelete.name}» і всі його значення буде видалено.`
    : undefined;

  return (
    <PageLayout
      title="Фільтри"
      searchPlaceholder="Назва або slug"
      searchValue={search}
      onSearch={pushSearch}
      onCreate={openCreate}
      buttonText="Додати фільтр"
    >
      <p className="text-sm text-muted-foreground">
        Фільтр працює як атрибут у WooCommerce: спочатку створіть його і додайте значення, потім
        позначте ці значення на товарі.
      </p>
      {data?.error ? (
        <p className="rounded-md border bg-card px-3 py-6 text-center text-sm text-muted-foreground">
          {data.error}
        </p>
      ) : data ? (
        <AttributesTable
          items={data.items}
          emptyMessage={search ? 'Нічого не знайдено' : 'Поки немає фільтрів'}
          pagination={pagination}
          deletingId={deleting ? pendingDelete?.id : null}
          onEdit={openEdit}
          onDelete={setPendingDelete}
        />
      ) : null}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDelete(null);
        }}
        title="Видалити фільтр?"
        description={deleteDescription}
        confirmLabel="Видалити"
        pending={deleting}
        onConfirm={handleDelete}
      />
    </PageLayout>
  );
}
