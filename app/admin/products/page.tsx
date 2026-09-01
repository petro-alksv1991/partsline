// app/admin/products/page.tsx
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { removeProduct } from '@/actions/admin/product.action';
import { buildProductSearchWhere } from '@/lib/product-search';
import { PAGE_SIZE } from '@/utils/app-constants';
import DeleteButton from '@/components/admin/DeleteButton';
import { EditAction, RowActions } from '@/components/admin/RowActions';

export default async function ProductsPage(props: {
  searchParams?: Promise<{ q?: string; page?: string }>;
}) {
  const searchParams = await props.searchParams;
  const rawQ = typeof searchParams?.q === 'string' ? searchParams.q : '';
  const qTrim = rawQ.trim();
  const page = Math.max(1, parseInt(searchParams?.page ?? '1', 10) || 1);

  const where = await buildProductSearchWhere(qTrim);

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: { category: true, images: true },
      orderBy: [{ updatedAt: 'desc' }],
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.product.count({ where }),
  ]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  function pageHref(p: number) {
    const params = new URLSearchParams();
    if (qTrim) params.set('q', qTrim);
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return `/admin/products${qs ? `?${qs}` : ''}`;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Товари</h1>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <form
            method="GET"
            action="/admin/products"
            className="flex w-full items-center gap-2 sm:w-auto"
          >
            <input
              type="text"
              name="q"
              defaultValue={qTrim}
              placeholder="Назва, код, крос-код…"
              className="h-9 w-full min-w-0 rounded-lg border border-gray-300 px-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 sm:w-64"
            />
            <button
              type="submit"
              aria-label="Шукати"
              title="Шукати"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-300 hover:bg-blue-50"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
            </button>
          </form>
          <Link
            href="/admin/products/new"
            className="shrink-0 rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
          >
            Додати товар
          </Link>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border bg-white">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2"></th>
              <th className="px-3 py-2 text-left">Назва</th>
              <th className="px-3 py-2">Код</th>
              <th className="px-3 py-2 text-right">Ціна</th>
              <th className="px-3 py-2 text-center">К-сть магазин</th>
              <th className="px-3 py-2 text-center">К-сть склад</th>
              <th className="px-3 py-2 text-left">Категорія</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="px-3 py-2">
                  <div className="flex justify-center">
                    {p.images.length ? (
                      <img src={p.images[0]?.url} alt={p.title} className="h-8 object-cover" />
                    ) : (
                      <div className="flex h-8 items-center justify-center text-xs text-gray-400">
                        нема фото
                      </div>
                    )}
                  </div>
                </td>
                <td className="px-3 py-2">{p.title}</td>
                <td className="px-3 py-2 text-center">{p.code ?? '—'}</td>
                <td className="px-3 py-2 text-right">{p.price.toString()} €</td>

                <td className="px-3 py-2 text-center">{p.quantityStore}</td>
                <td className="px-3 py-2 text-center">{p.quantityStock}</td>

                <td className="px-3 py-2">{p.category?.name ?? '—'}</td>
                <td className="px-3 py-2 text-right">
                  <RowActions>
                    <EditAction href={`/admin/products/${p.id}`} />
                    <DeleteButton onDelete={removeProduct.bind(null, p.id)} />
                  </RowActions>
                </td>
              </tr>
            ))}
            {!products.length && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-gray-500">
                  Поки немає товарів
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-col gap-3 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Показано {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} з {total}{' '}
            товарів
          </span>
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            {page > 1 ? (
              <Link
                href={pageHref(page - 1)}
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
              >
                ← Попередня
              </Link>
            ) : (
              <span className="rounded-md border px-3 py-1.5 text-gray-300 cursor-not-allowed">
                ← Попередня
              </span>
            )}
            <span className="px-2">
              Стор. {page} / {totalPages}
            </span>
            {page < totalPages ? (
              <Link
                href={pageHref(page + 1)}
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
              >
                Наступна →
              </Link>
            ) : (
              <span className="rounded-md border px-3 py-1.5 text-gray-300 cursor-not-allowed">
                Наступна →
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
