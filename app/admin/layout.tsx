import type { Metadata } from "next";
import { getAuthSession } from "@/lib/auth";
import { getPendingOrdersCount } from "@/actions/admin/orders.action";
import { AdminNav } from "@/components/admin/AdminNav";
import { ModalProvider } from "@/context/ModalContext";
import { Toaster } from "@/components/ui/sonner";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  const session = await getAuthSession();
  const hasPendingOrders =
    session?.user?.role === "ADMIN" && (await getPendingOrdersCount()) > 0;

  return (
    <ModalProvider>
      <div className="bg-gray-50 min-h-full">
        <header className="border-b bg-white">
          <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
            <div className="font-bold">Адмінка PARTSLINE</div>
            {session?.user?.role === "ADMIN" && (
              <AdminNav hasPendingOrders={hasPendingOrders} />
            )}
          </div>
        </header>
        <main className="max-w-7xl mx-auto px-4 py-6">{children}</main>
        {modal}
        <Toaster richColors position="top-right" closeButton />
      </div>
    </ModalProvider>
  );
}
