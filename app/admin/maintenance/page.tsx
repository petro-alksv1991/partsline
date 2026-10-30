'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { deleteDossier, getDossiers } from '@/actions/admin/dossier.action';
import { deleteMaintenance } from '@/actions/admin/maintenance-work.action';
import type { DossiersData } from '@/types/dossier.type';
import PageLayout from '@/components/common/layout/PageLayout';
import {
  useDossierCreateModal,
  useDossierEditModal,
} from '@/components/maintenance/DossierFormDialog';
import { useMaintenanceCategoryCreateModal } from '@/components/maintenance/MaintenanceCategoryFormDialog';
import { MaintenanceDossiersTable } from '@/components/maintenance/MaintenanceDossiersTable';
import { Button } from '@/components/ui/button';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { toast } from 'sonner';

const headerButtonClassName =
  'h-9 w-full rounded-md border px-3 py-1.5 whitespace-nowrap hover:bg-gray-50 sm:w-auto';

export default function MaintenancePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const search = searchParams.get('search')?.trim() ?? '';
  const expandedParam = searchParams.get('expanded');
  const defaultExpandedId = expandedParam ? parseInt(expandedParam, 10) || undefined : undefined;

  const [data, setData] = useState<DossiersData | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deletingMaintenanceId, setDeletingMaintenanceId] = useState<
    number | null
  >(null);

  const loadData = () => getDossiers(page, search).then(setData);
  const openCreateDossier = useDossierCreateModal(loadData);
  const openEditDossier = useDossierEditModal(loadData);
  const openCreateCategory = useMaintenanceCategoryCreateModal();

  useEffect(() => {
    loadData();
  }, [page, search]);

  const pushSearch = (value: string) => {
    const params = new URLSearchParams();
    if (value.trim()) params.set('search', value.trim());
    router.push(`/admin/maintenance${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    const result = await deleteDossier(id);
    setDeletingId(null);
    if (await handleAdminActionResult(result)) return;
    loadData();
  };

  const handleDeleteMaintenance = async (id: number) => {
    setDeletingMaintenanceId(id);
    const result = await deleteMaintenance(id);
    setDeletingMaintenanceId(null);
    if (await handleAdminActionResult(result)) return;
    loadData();
  };

  const pagination = data
    ? {
        page,
        totalPages: data.totalPages,
        total: data.total,
        pageSize: data.pageSize,
        pageHref: (p: number) => {
          const params = new URLSearchParams();
          if (p > 1) params.set('page', String(p));
          if (search) params.set('search', search);
          const qs = params.toString();
          return `/admin/maintenance${qs ? `?${qs}` : ''}`;
        },
      }
    : undefined;

  return (
    <PageLayout
      title="TO"
      showSearch
      searchPlaceholder="Пошук за маркою, номером або телефоном"
      searchValue={search}
      onSearch={pushSearch}
      onCreate={openCreateDossier}
      buttonText="Створити досьє"
      actions={
        <>
          <Button
            type="button"
            variant="outline"
            className={headerButtonClassName}
            onClick={openCreateCategory}
          >
            Створити категорію
          </Button>
          <Button
            type="button"
            variant="outline"
            className={headerButtonClassName}
            onClick={() => toast('Перегляд категорій ще не реалізовано')}
          >
            Переглянути категорії
          </Button>
        </>
      }
    >
      <MaintenanceDossiersTable
        data={data?.dossiers ?? []}
        emptyMessage={search ? 'Нічого не знайдено' : 'Поки немає досьє'}
        pagination={pagination}
        deletingId={deletingId}
        deletingMaintenanceId={deletingMaintenanceId}
        defaultExpandedId={defaultExpandedId}
        onEdit={openEditDossier}
        onDelete={handleDelete}
        onDeleteMaintenance={handleDeleteMaintenance}
      />
    </PageLayout>
  );
}
