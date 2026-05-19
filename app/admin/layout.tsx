import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { AdminNav } from "@/components/admin/AdminNav";
import { ModalProvider } from "@/context/ModalContext";
import { Toaster } from "@/components/ui/sonner";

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
  return (
    <ModalProvider>
      <div className="bg-gray-50 min-h-full">
        <header className="border-b bg-white">
          <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
            <div className="font-bold">Адмінка PARTSLINE</div>
            {session?.user?.role === "ADMIN" && <AdminNav />}
          </div>
        </header>
        <main className="max-w-7xl mx-auto px-4 py-6">{children}</main>
        {modal}
        <Toaster richColors position="top-right" closeButton />
      </div>
    </ModalProvider>
  );
}
