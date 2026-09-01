import Link from "next/link";
import { notFound } from "next/navigation";
import { getInvoiceById } from "@/actions/admin/invoice.action";
import InvoiceForm from "@/components/admin/InvoiceForm";

export default async function InvoiceEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const invoiceId = Number(id);

  const invoice = await getInvoiceById(invoiceId);

  if (!invoice) notFound();

  const initialData = {
    id: invoice.id,
    number: invoice.number,
    date: invoice.date.toISOString().slice(0, 10),
    supplier: invoice.supplier,
    items: invoice.items.map((it) => ({
      productId: it.productId,
      title: it.product.title,
      code: it.product.code ?? "",
      price: parseFloat(it.price.toString()),
      qty: it.qty,
      quantityStore: it.product.quantityStore,
    })),
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">
          Редагування накладної{" "}
          <span className="text-gray-500">{invoice.number}</span>
        </h1>
        <Link
          href="/admin/invoice"
          className="rounded-md border px-3 py-1.5 text-center text-sm whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку
        </Link>
      </div>

      <div className="rounded-xl border bg-white p-4 sm:p-6">
        <InvoiceForm initialData={initialData} />
      </div>
    </div>
  );
}
