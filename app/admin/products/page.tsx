// app/admin/products/page.tsx
import Link from 'next/link';
import NewProductPage from './new/page';
import { prisma } from '@/lib/prisma';


const PAGE_SIZE = 30;

export default async function ProductsPage(
  props: { searchParams?: Promise<{ q?: string; modal?: string; page?: string }> }
) {
  const searchParams = await props.searchParams;
  const rawQ = typeof searchParams?.q === 'string' ? searchParams.q : '';
  const qTrim = rawQ.trim();
  const showAddModal = (searchParams?.modal || '') === 'add';
  const page = Math.max(1, parseInt(searchParams?.page ?? '1', 10) || 1);

  // Беремо строго значення після двокрапки, чистимо пробіли/роздільники
  function normalizePartCode(input: string) {
    if (!input) return '';
    return input
      .split(':')
      .pop()! // тільки те, що після ':'
      .trim()
      .toUpperCase()
      .replace(/[,;|]/g, ' ')
      .replace(/\s+/g, '')
      .replace(/[^A-Z0-9\-_.]/g, '');
  }
  const qNorm = normalizePartCode(qTrim);

  // Для пошуку по crossCode: видаляємо всі пробіли з запиту і збереженого поля,
  // щоб "mj789p" знаходило "mj 789 p", "579f" → "Cross: 5 7 9f" тощо
  const qCrossSearch = qTrim.replace(/\s+/g, '').toUpperCase();

  let crossIds: number[] = [];
  if (qCrossSearch) {
    const rows = await prisma.$queryRaw<{ id: number }[]>`
      SELECT id FROM "Product"
      WHERE upper(regexp_replace(COALESCE("crossCode", ''), '[[:space:]]+', '', 'g'))
        LIKE ${`%${qCrossSearch}%`}
    `;
    crossIds = rows.map((r: { id: number }) => r.id);
  }

  const where: any = qTrim
    ? {
        OR: [
          { title: { contains: qTrim, mode: 'insensitive' } },
          { sku:  { contains: qNorm, mode: 'insensitive' } },
          { code: { contains: qNorm, mode: 'insensitive' } },
          ...(crossIds.length > 0 ? [{ id: { in: crossIds } }] : []),
        ],
      }
    : {};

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
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Товари</h1>
        <div className="flex items-center gap-3">
          <form method="GET" action="/admin/products" className="flex items-center gap-2">
            <input
              type="text"
              name="q"
              defaultValue={qTrim}
              placeholder="Назва, код, крос-код…"
              className="h-9 w-64 rounded-lg border border-gray-300 px-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
            />
            <button
              type="submit"
              aria-label="Шукати"
              title="Шукати"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 hover:bg-blue-50"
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
            href="/admin/products?modal=add"
            className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
          >
            Додати товар
          </Link>
        </div>
      </div>

      <div className="rounded-md border bg-white">
        <table className="w-full text-sm">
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
                <td className="px-3 py-2 flex justify-center">
                  {p.images.length ? (
                      <img src={p.images[0]?.url} alt={p.title} className=" h-8 object-cover" />
                    ): (
                      <div className="h-8 flex items-center justify-center text-gray-400">нема фото</div>
                  )}
                </td>
                <td className="px-3 py-2">{p.title}</td>
                <td className="px-3 py-2 text-center">{p.code ?? '—'}</td>
                <td className="px-3 py-2 text-right">{p.price.toString()} €</td>
                
                <td className="px-3 py-2 text-center">{p.quantityStore}</td>
                <td className="px-3 py-2 text-center">{p.quantityStock}</td>
                
                <td className="px-3 py-2">{p.category?.name ?? '—'}</td>
                <td className="px-3 py-2 text-right">
                  <Link href={`/admin/products/${p.id}`} className="text-blue-600 hover:underline">
                    Редагувати
                  </Link>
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
        <div className="flex items-center justify-between text-sm text-gray-600">
          <span>
            Показано {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} з {total} товарів
          </span>
          <div className="flex items-center gap-2">
            {page > 1 ? (
              <Link
                href={pageHref(page - 1)}
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
              >
                ← Попередня
              </Link>
            ) : (
              <span className="rounded-md border px-3 py-1.5 text-gray-300 cursor-not-allowed">← Попередня</span>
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
              <span className="rounded-md border px-3 py-1.5 text-gray-300 cursor-not-allowed">Наступна →</span>
            )}
          </div>
        </div>
      )}

    {showAddModal ? (
      <div role="dialog" aria-modal="true" className="fixed inset-0 z-50">
        <div className="absolute inset-0 bg-black/50"></div>
        <div className="relative mx-auto mt-10 w-[95vw] max-w-5xl rounded-xl bg-white shadow-lg">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-lg font-semibold">Додати товар</h2>
            <Link href="/admin/products" className="rounded-md p-2 hover:bg-gray-100" aria-label="Закрити">✕</Link>
          </div>
          <div className="h-[80vh] overflow-y-auto p-4">
            {/* Рендеримо лише форму додавання товару без хедера/футера */}
            <NewProductPage />
          </div>
        </div>
      </div>
    ) : null}
    </div>
  );
}