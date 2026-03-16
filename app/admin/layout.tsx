import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import AdminLogoutButton from "@/components/admin/AdminLogoutButton";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);
  async function logout() {
    "use server";
    const store = cookies();
    const all = store.getAll();
    for (const cookie of all) {
      store.delete({
        name: cookie.name,
        path: "/",
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
      });
    }
    redirect("/admin/login");
  }

  return (
    <div className="bg-gray-50 h-full">
      <header className="border-b bg-white">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="font-bold">Адмінка PARTSLINE</div>
          {session?.user?.role === "ADMIN" && (
            <nav className="flex items-center gap-4 text-sm">
              <Link href="/admin" className="hover:underline">
                Панель
              </Link>
              <Link
                href="/admin/users"
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
              >
                Користувачі
              </Link>
              <Link
                href="/admin/profile"
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
              >
                Профіль
              </Link>
              <Link
                href="/admin/categories"
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
              >
                Категорії
              </Link>
              <Link
                href="/admin/contacts"
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
              >
                Контакти
              </Link>
              <Link
                href="/admin/invoice"
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
              >
                Прихід
              </Link>
              <Link
                href="/admin/products"
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
              >
                Товари
              </Link>
              <Link
                href="/admin/orders"
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
              >
                Замовлення
              </Link>
              <Link
                href="/admin/discount"
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
              >
                Знижка
              </Link>
              <Link
                href="/admin/feedback"
                className="rounded-md border px-3 py-1.5 hover:bg-gray-50"
              >
                Зворотній звязок
              </Link>

              {/*<form action={logout}>
                <button className="text-red-600 hover:underline" type="submit">
                  Вийти
                </button>
              </form>*/}
              <AdminLogoutButton />
            </nav>
          )}
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 py-6 h-full">{children}</main>
      {modal}
    </div>
  );
}
