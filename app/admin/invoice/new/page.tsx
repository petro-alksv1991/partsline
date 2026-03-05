import Link from "next/link";
import InvoiceForm from "@/components/admin/InvoiceForm";

export default function InvoiceNewPage() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Нова накладна</h1>
        <Link
          href="/admin/invoice"
          className="rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50"
        >
          ← До списку
        </Link>
      </div>

      <div className="rounded-xl border bg-white p-6">
        <InvoiceForm />
      </div>
    </div>
  );
}
