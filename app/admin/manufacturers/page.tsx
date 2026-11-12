import ManufacturersTable from '@/components/admin/manufacturers/ManufacturersTable';
import { getManufacturersPage } from '@/actions/admin/manufacturer.action';

export default async function ManufacturersPage(props: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const searchParams = await props.searchParams;
  const rawQ = typeof searchParams?.q === 'string' ? searchParams.q : '';
  const qTrim = rawQ.trim();
  const initial = await getManufacturersPage(1, qTrim);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Виробники</h1>
        <form
          method="GET"
          action="/admin/manufacturers"
          className="flex w-full items-center gap-2 sm:w-auto"
        >
          <input
            type="text"
            name="q"
            defaultValue={qTrim}
            placeholder="Назва виробника"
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
      </div>

      {initial.error ? (
        <p className="rounded-md border bg-white px-3 py-6 text-center text-sm text-gray-500">
          {initial.error}
        </p>
      ) : (
        <ManufacturersTable key={qTrim} initial={initial} search={qTrim} />
      )}
    </div>
  );
}
