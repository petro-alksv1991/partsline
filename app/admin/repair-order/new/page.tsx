import Link from "next/link"
import RepairOrderForm from "@/components/repair-order/RepairOrderForm"

export default function RepairOrderNewPage() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Новий кошторис</h1>
        <Link href="/admin/repair-order" className="rounded-md border px-3 py-1.5 hover:bg-muted">
          ← До списку кошторисів
        </Link>
      </div>
      <RepairOrderForm />
    </div>
  )
}
