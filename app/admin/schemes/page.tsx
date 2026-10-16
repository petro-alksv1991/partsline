import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { EditAction, RowActions } from "@/components/admin/RowActions";
import { SchemeDeleteButton } from "@/components/admin/schemes/SchemeDeleteButton";
import { PAGE_SIZE } from "@/utils/app-constants";

export default async function SchemesPage(props: {
  searchParams?: Promise<{ page?: string }>;
}) {
  const searchParams = await props.searchParams;
  const page = Math.max(1, parseInt(searchParams?.page ?? "1", 10) || 1);

  const [schemes, total] = await Promise.all([
    prisma.scheme.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { markers: true } } },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.scheme.count(),
  ]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  function pageHref(p: number) {
    return p > 1 ? `/admin/schemes?page=${p}` : "/admin/schemes";
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Схеми</h1>
        <Link
          href="/admin/schemes/new"
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          Додати схему
        </Link>
      </div>

      <div className="overflow-x-auto rounded-md border bg-white">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2"></th>
              <th className="px-3 py-2 text-left">Схема</th>
              <th className="px-3 py-2 text-left">Створено</th>
              <th className="px-3 py-2 text-center">Маркерів</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {schemes.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-gray-500">
                  Поки немає схем
                </td>
              </tr>
            )}
            {schemes.map((scheme) => (
              <tr key={scheme.id} className="border-t">
                <td className="px-3 py-2">
                  <img
                    src={scheme.imageUrl}
                    alt={`Схема №${scheme.id}`}
                    className="h-10 w-14 rounded border object-cover"
                  />
                </td>
                <td className="px-3 py-2 font-medium">
                  <Link href={`/admin/schemes/${scheme.id}`} className="hover:underline">
                    Схема №{scheme.id}
                  </Link>
                </td>
                <td className="px-3 py-2 text-gray-500">
                  {scheme.createdAt.toLocaleDateString("uk-UA")}
                </td>
                <td className="px-3 py-2 text-center">{scheme._count.markers}</td>
                <td className="px-3 py-2 text-right">
                  <RowActions>
                    <EditAction href={`/admin/schemes/${scheme.id}`} />
                    <SchemeDeleteButton id={scheme.id} />
                  </RowActions>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm text-gray-600">
          {page > 1 && (
            <Link href={pageHref(page - 1)} className="rounded-md border px-3 py-1.5 hover:bg-gray-50">
              ← Попередня
            </Link>
          )}
          <span className="px-2">
            Стор. {page} / {totalPages}
          </span>
          {page < totalPages && (
            <Link href={pageHref(page + 1)} className="rounded-md border px-3 py-1.5 hover:bg-gray-50">
              Наступна →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
