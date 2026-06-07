// app/admin/categories/page.tsx
import { Fragment } from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import DeleteButton from "@/components/admin/DeleteButton";
import { removeCategory } from "@/actions/admin/categories.action";
import { PAGE_SIZE } from "@/utils/app-constants";

export default async function CategoriesPage(
  props: {
    searchParams?: Promise<{ page?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const page = Math.max(1, parseInt(searchParams?.page ?? "1", 10) || 1);

  const [roots, total] = await Promise.all([
    prisma.category.findMany({
      where: { parentId: null },
      include: { children: { orderBy: [{ sort: "asc" }, { name: "asc" }] } },
      orderBy: [{ sort: "asc" }, { name: "asc" }],
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.category.count({ where: { parentId: null } }),
  ]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  function pageHref(p: number) {
    return p > 1 ? `/admin/categories?page=${p}` : "/admin/categories";
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Категорії</h1>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/categories/new"
            className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
          >
            Додати категорію
          </Link>
        </div>
      </div>

      <div className="rounded-md border bg-white">
        <table className="w-full text-sm">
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
            {roots.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-gray-500">
                  Поки немає категорій
                </td>
              </tr>
            )}
            {roots.map((cat) => (
              <Fragment key={cat.id}>
                <tr className="border-t">
                  <td className="px-3 py-2">
                    {cat.image ? (
                      <img
                        src={cat.image}
                        alt={cat.name}
                        className="h-8 w-8 object-cover rounded"
                      />
                    ) : (
                      <div className="h-8 w-8 flex items-center justify-center text-gray-300 text-xs">
                        —
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 font-medium">{cat.name}</td>
                  <td className="px-3 py-2 text-gray-500">{cat.slug}</td>
                  <td className="px-3 py-2 text-center">
                    {cat.showOnHome ? "✓" : ""}
                  </td>
                  <td className="px-3 py-2 text-center">{cat.sort}</td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex gap-8 justify-end">
                      <Link
                        href={`/admin/categories/${cat.id}`}
                        className="text-blue-600 hover:underline"
                      >
                        Редагувати
                      </Link>
                      <DeleteButton onDelete={removeCategory.bind(null, cat.id)} />
                    </div>
                  </td>
                </tr>
                {cat.children.map((sub) => (
                  <tr key={`sub-${sub.id}`} className="border-t text-gray-600">
                    <td className="px-3 py-2">
                      {sub.image ? (
                        <img
                          src={sub.image}
                          alt={sub.name}
                          className="h-8 w-8 object-cover rounded"
                        />
                      ) : (
                        <div className="h-8 w-8 flex items-center justify-center text-gray-300 text-xs">
                          —
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 pl-6">— {sub.name}</td>
                    <td className="px-3 py-2 text-gray-500">{sub.slug}</td>
                    <td className="px-3 py-2 text-center">
                      {sub.showOnHome ? "✓" : ""}
                    </td>
                    <td className="px-3 py-2 text-center">{sub.sort}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex gap-8 justify-end">
                        <Link
                          href={`/admin/categories/${sub.id}`}
                          className="text-blue-600 hover:underline"
                        >
                          Редагувати
                        </Link>
                        <DeleteButton onDelete={removeCategory.bind(null, sub.id)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-gray-600">
          <span>
            Показано {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, total)} з {total} категорій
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
