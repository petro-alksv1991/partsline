import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { User, Role } from "@prisma/client";
import DeleteButton from "@/components/admin/DeleteButton";
import { removeUser } from "./actions";

const userRole = {
  [Role.USER]: 'Користувач',
  [Role.ADMIN]: 'Admin',
  [Role.USER_PRO]:'Користувач Pro'
} 

export default async function UsersPage() {
  const users: User[] = await prisma.user.findMany();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Користувачі</h1>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/users/new"
            className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
          >
            Додати користувача
          </Link>
        </div>
      </div>

      <div className="rounded-md border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2 text-left">Id</th>
              <th className="px-3 py-2 text-left">Імя</th>
              <th className="px-3 py-2 text-left">Телефон</th>
              <th className="px-3 py-2 text-left">Пошта</th>
              <th className="px-3 py-2 text-left">Роль</th>
              <th className="px-3 py-2 text-left"></th>
            </tr>
          </thead>
          <tbody>
            {users.length &&
              users.map((user) => (
                <tr key={user.id} className="border-t">
                  <td className="px-3 py-2">{user.id}</td>
                  <td className="px-3 py-2">
                    {user.firstName} {user.lastName}
                  </td>
                  <td className="px-3 py-2">{user.phone}</td>
                  <td className="px-3 py-2">{user.email}</td>
                  <td className="px-3 py-2">{userRole[user.role]}</td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex gap-8 justify-end">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="text-blue-600 hover:underline"
                      >
                        Редагувати
                      </Link>
                      <DeleteButton onDelete={removeUser.bind(null, user.id)} />
                    </div>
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
    </div>
  );
}
