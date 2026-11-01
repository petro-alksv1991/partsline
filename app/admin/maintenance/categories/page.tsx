'use client';

import { Fragment, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  deleteMaintenanceCategory,
  getMaintenanceCategoriesPage,
  type MaintenanceCategoryOption,
} from '@/actions/admin/maintenance-category.action';
import PrevNextPagination from '@/components/admin/PrevNextPagination';
import { DeleteAction, EditAction, RowActions } from '@/components/admin/RowActions';
import PageLayout from '@/components/common/layout/PageLayout';
import {
  useMaintenanceCategoryCreateModal,
  useMaintenanceCategoryEditModal,
} from '@/components/maintenance/MaintenanceCategoryFormDialog';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';

export default function MaintenanceCategoriesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const [roots, setRoots] = useState<MaintenanceCategoryOption[] | null>(null);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(1);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const setPage = (p: number, replace = false) => {
    const href =
      p > 1 ? `/admin/maintenance/categories?page=${p}` : '/admin/maintenance/categories';
    if (replace) router.replace(href);
    else router.push(href);
  };

  const loadData = async (p = page) => {
    setLoading(true);
    try {
      const data = await getMaintenanceCategoriesPage(p);
      if (data.roots.length === 0 && p > 1) {
        setPage(p - 1, true);
        return;
      }
      setRoots(data.roots);
      setTotal(data.total);
      setPageSize(data.pageSize);
    } finally {
      setLoading(false);
    }
  };
  const openCreateCategory = useMaintenanceCategoryCreateModal(() => loadData());
  const openEditCategory = useMaintenanceCategoryEditModal(() => loadData());

  useEffect(() => {
    loadData(page);
  }, [page]);

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    const result = await deleteMaintenanceCategory(id);
    setDeletingId(null);
    if (await handleAdminActionResult(result)) return;
    if (result?.status === Status.ERROR) {
      toast.error(result.message);
      return;
    }
    toast.success(result?.message ?? 'Категорію видалено');
    loadData();
  };

  const renderImage = (cat: MaintenanceCategoryOption) =>
    cat.imageUrl ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={cat.imageUrl}
        alt={cat.name}
        width={32}
        height={32}
        className="h-8 w-8 rounded object-cover"
      />
    ) : null;

  const renderActions = (cat: MaintenanceCategoryOption) => (
    <RowActions>
      <EditAction
        onClick={() =>
          openEditCategory({
            id: cat.id,
            name: cat.name,
            parentId: cat.parentId,
            imageUrl: cat.imageUrl,
          })
        }
      />
      <DeleteAction onClick={() => handleDelete(cat.id)} disabled={deletingId === cat.id} />
    </RowActions>
  );

  const renderChildren = (nodes: MaintenanceCategoryOption[], depth: number): ReactNode =>
    nodes.map((sub) => (
      <Fragment key={sub.id}>
        <tr className="border-t text-gray-600">
          <td className="px-3 py-2">{renderImage(sub)}</td>
          <td className="px-3 py-2" style={{ paddingLeft: `${0.75 + depth * 0.75}rem` }}>
            — {sub.name}
          </td>
          <td className="px-3 py-2 text-right">{renderActions(sub)}</td>
        </tr>
        {renderChildren(sub.children, depth + 1)}
      </Fragment>
    ));

  return (
    <PageLayout
      title="Категорії ТО"
      showSearch={false}
      onCreate={openCreateCategory}
      buttonText="Створити категорію"
      actions={
        <Link
          href="/admin/maintenance"
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку ТО
        </Link>
      }
    >
      <div className="relative overflow-x-auto rounded-md border bg-white">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-md bg-white/70">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="w-14 px-3 py-2"></th>
              <th className="px-3 py-2 text-left">Назва</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {roots?.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-6 text-center text-gray-500">
                  Поки немає категорій
                </td>
              </tr>
            )}
            {roots?.map((cat) => (
              <Fragment key={cat.id}>
                <tr className="border-t">
                  <td className="px-3 py-2">{renderImage(cat)}</td>
                  <td className="px-3 py-2 font-medium">{cat.name}</td>
                  <td className="px-3 py-2 text-right">{renderActions(cat)}</td>
                </tr>
                {renderChildren(cat.children, 1)}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <PrevNextPagination
        page={page}
        total={total}
        pageSize={pageSize}
        loading={loading}
        label="категорій"
        onPageChange={(p) => setPage(p)}
      />
    </PageLayout>
  );
}
