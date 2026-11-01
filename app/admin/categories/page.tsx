// app/admin/categories/page.tsx
'use client';

import { Fragment, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import type { Category } from '@prisma/client';
import { DeleteAction, EditAction, RowActions } from '@/components/admin/RowActions';
import PrevNextPagination from '@/components/admin/PrevNextPagination';
import { getCategoriesPage, removeCategory } from '@/actions/admin/categories.action';
import { runAdminAction } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';

type CategoryWithChildren = Category & { children: Category[] };

export default function CategoriesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const [roots, setRoots] = useState<CategoryWithChildren[] | null>(null);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(1);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const setPage = (p: number, replace = false) => {
    const href = p > 1 ? `/admin/categories?page=${p}` : '/admin/categories';
    if (replace) router.replace(href);
    else router.push(href);
  };

  const loadData = async (p = page) => {
    setLoading(true);
    try {
      const data = await getCategoriesPage(p);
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

  useEffect(() => {
    loadData(page);
  }, [page]);

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    const result = await runAdminAction(() => removeCategory(id));
    setDeletingId(null);
    if (!result) return;
    if (result.status === Status.ERROR) {
      toast.error(result.message);
      return;
    }
    loadData();
  };

  const renderImage = (cat: Category) =>
    cat.image ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={cat.image} alt={cat.name} className="h-8 w-8 object-cover rounded" />
    ) : (
      <div className="h-8 w-8 flex items-center justify-center text-gray-300 text-xs">—</div>
    );

  const renderActions = (cat: Category) => (
    <RowActions>
      <EditAction
        href={`/admin/categories/${cat.id}${page > 1 ? `?page=${page}` : ''}`}
      />
      <DeleteAction onClick={() => handleDelete(cat.id)} disabled={deletingId === cat.id} />
    </RowActions>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Категорії</h1>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/categories/new"
            className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
          >
            Додати категорію
          </Link>
        </div>
      </div>

      <div className="relative overflow-x-auto rounded-md border bg-white">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-md bg-white/70">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2"></th>
              <th className="px-3 py-2 text-left">Назва</th>
              <th className="px-3 py-2 text-left">Slug</th>
              <th className="px-3 py-2 text-center">На головній</th>
              <th className="px-3 py-2 text-center">Сортування</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {roots?.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-gray-500">
                  Поки немає категорій
                </td>
              </tr>
            )}
            {roots?.map((cat) => (
              <Fragment key={cat.id}>
                <tr className="border-t">
                  <td className="px-3 py-2">{renderImage(cat)}</td>
                  <td className="px-3 py-2 font-medium">{cat.name}</td>
                  <td className="px-3 py-2 text-gray-500">{cat.slug}</td>
                  <td className="px-3 py-2 text-center">{cat.showOnHome ? '✓' : ''}</td>
                  <td className="px-3 py-2 text-center">{cat.sort}</td>
                  <td className="px-3 py-2 text-right">{renderActions(cat)}</td>
                </tr>
                {cat.children.map((sub) => (
                  <tr key={`sub-${sub.id}`} className="border-t text-gray-600">
                    <td className="px-3 py-2">{renderImage(sub)}</td>
                    <td className="px-3 py-2 pl-6">— {sub.name}</td>
                    <td className="px-3 py-2 text-gray-500">{sub.slug}</td>
                    <td className="px-3 py-2 text-center">{sub.showOnHome ? '✓' : ''}</td>
                    <td className="px-3 py-2 text-center">{sub.sort}</td>
                    <td className="px-3 py-2 text-right">{renderActions(sub)}</td>
                  </tr>
                ))}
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
    </div>
  );
}
