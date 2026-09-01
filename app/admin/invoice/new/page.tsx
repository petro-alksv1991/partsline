import Link from "next/link";
import InvoiceForm from "@/components/admin/InvoiceForm";

export default function InvoiceNewPage() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Нова накладна</h1>
        <Link
          href="/admin/invoice"
          className="rounded-md border px-3 py-1.5 text-center text-sm whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку
        </Link>
      </div>

      <div className="rounded-xl border bg-white p-4 sm:p-6">
        <InvoiceForm />
      </div>
    </div>
  );
}
