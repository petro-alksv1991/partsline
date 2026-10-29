import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Role } from "@prisma/client";
import DeleteButton from "@/components/admin/DeleteButton";
import { EditAction, RowActions } from "@/components/admin/RowActions";
import { removeUser } from "./actions";
import { PAGE_SIZE } from "@/utils/app-constants";

const userRole = {
  [Role.USER]: 'Користувач',
  [Role.ADMIN]: 'Admin',
  [Role.USER_PRO]:'Користувач Pro'
} 

export default async function UsersPage(props: {
  searchParams?: Promise<{ page?: string }>;
}) {
  const searchParams = await props.searchParams;
  const page = Math.max(1, parseInt(searchParams?.page ?? "1", 10) || 1);

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.user.count(),
  ]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  function pageHref(p: number) {
    return p > 1 ? `/admin/users?page=${p}` : "/admin/users";
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Користувачі</h1>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/users/new"
            className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
          >
            Додати користувача
          </Link>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2 text-left">#</th>
              <th className="px-3 py-2 text-left"></th>
              <th className="px-3 py-2 text-left">Імя</th>
              <th className="px-3 py-2 text-left">Телефон</th>
              <th className="px-3 py-2 text-left">Пошта</th>
              <th className="px-3 py-2 text-left">Роль</th>
              <th className="px-3 py-2 text-left"></th>
            </tr>
          </thead>
          <tbody>
            {users.length &&
              users.map((user, index) => (
                <tr key={user.id} className="border-t">
                  <td className="px-3 py-2">
                    {(page - 1) * PAGE_SIZE + index + 1}
                  </td>
                  <td className="px-3 py-2">{user.id}</td>
                  <td className="px-3 py-2">
                    {user.firstName} {user.lastName}
                  </td>
                  <td className="px-3 py-2">{user.phone}</td>
                  <td className="px-3 py-2">{user.email}</td>
                  <td className="px-3 py-2">{userRole[user.role]}</td>
                  <td className="px-3 py-2 text-right">
                    <RowActions>
                      <EditAction href={`/admin/users/${user.id}`} />
                      <DeleteButton onDelete={removeUser.bind(null, user.id)} />
                    </RowActions>
                  </td>
                </tr>
              ))}
            {!users.length && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-gray-500">
                  Поки немає користувачів
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-col gap-3 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Показано {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, total)} з {total} користувачів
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
