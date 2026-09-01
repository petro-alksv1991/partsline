import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import DeleteButton from '@/components/admin/DeleteButton';
import { EditAction, RowActions } from '@/components/admin/RowActions';
import { deleteInvoiceById } from '@/actions/admin/invoice.action';
import { PAGE_SIZE } from '@/utils/app-constants';

export default async function InvoicePage(
  props: {
    searchParams?: Promise<{ page?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const page = Math.max(1, parseInt(searchParams?.page ?? '1', 10) || 1);

  const [invoices, total] = await Promise.all([
    prisma.invoice.findMany({
      orderBy: { date: 'desc' },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.invoice.count(),
  ]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  function pageHref(p: number) {
    return `/admin/invoice${p > 1 ? `?page=${p}` : ''}`;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Накладні</h1>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/invoice/new"
            className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
          >
            Додати накладну
          </Link>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2 text-left">Номер</th>
              <th className="px-3 py-2 text-left">Дата</th>
              <th className="px-3 py-2 text-left">Постачальник</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id} className="border-t">
                <td className="px-3 py-2">{inv.number}</td>
                <td className="px-3 py-2">{inv.date.toLocaleDateString('uk-UA')}</td>
                <td className="px-3 py-2">{inv.supplier ?? '—'}</td>
                <td className="px-3 py-2 text-right">
                  <RowActions>
                    <EditAction href={`/admin/invoice/${inv.id}`} />
                    <DeleteButton onDelete={deleteInvoiceById.bind(null, inv.id)} />
                  </RowActions>
                </td>
              </tr>
            ))}
            {!invoices.length && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-gray-500">
                  Поки немає накладних
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-col gap-3 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Показано {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} з {total} накладних
          </span>
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            {page > 1 ? (
              <Link href={pageHref(page - 1)} className="rounded-md border px-3 py-1.5 hover:bg-gray-50">
                ← Попередня
              </Link>
            ) : (
              <span className="rounded-md border px-3 py-1.5 text-gray-300 cursor-not-allowed">← Попередня</span>
            )}
            <span className="px-2">Стор. {page} / {totalPages}</span>
            {page < totalPages ? (
              <Link href={pageHref(page + 1)} className="rounded-md border px-3 py-1.5 hover:bg-gray-50">
                Наступна →
              </Link>
            ) : (
              <span className="rounded-md border px-3 py-1.5 text-gray-300 cursor-not-allowed">Наступна →</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
