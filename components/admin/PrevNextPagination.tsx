'use client';

type Props = {
  page: number;
  total: number;
  pageSize: number;
  loading?: boolean;
  label?: string;
  onPageChange: (page: number) => void;
};

export default function PrevNextPagination({
  page,
  total,
  pageSize,
  loading,
  label = '',
  onPageChange,
}: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  function goTo(p: number) {
    if (p < 1 || p > totalPages || p === page) return;
    onPageChange(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="flex flex-col gap-3 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
      <span>
        Показано {from}–{to} з {total}
        {label ? ` ${label}` : ''}
      </span>
      <div className="flex items-center justify-between gap-2 sm:justify-end">
        {page > 1 ? (
          <button
            type="button"
            onClick={() => goTo(page - 1)}
            disabled={loading}
            className="rounded-md border px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50"
          >
            ← Попередня
          </button>
        ) : (
          <span className="rounded-md border px-3 py-1.5 text-gray-300 cursor-not-allowed">
            ← Попередня
          </span>
        )}

        <span className="px-2">
          Стор. {page} / {totalPages}
        </span>

        {page < totalPages ? (
          <button
            type="button"
            onClick={() => goTo(page + 1)}
            disabled={loading}
            className="rounded-md border px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50"
          >
            Наступна →
          </button>
        ) : (
          <span className="rounded-md border px-3 py-1.5 text-gray-300 cursor-not-allowed">
            Наступна →
          </span>
        )}
      </div>
    </div>
  );
}
