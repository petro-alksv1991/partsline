import { notFound } from "next/navigation"
import Link from "next/link"
import RepairOrderForm from "@/components/repair-order/RepairOrderForm"
import { getRepairOrderById } from "@/actions/admin/repair-order.actions"

interface Props {
  params: Promise<{ id: string }>
}

export default async function RepairOrderEditPage({ params }: Props) {
  const { id } = await params
  const order = await getRepairOrderById(Number(id))

  if (!order) {
    notFound()
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Редагування кошторису #{order.id}</h1>
        <Link href="/admin/repair-order" className="rounded-md border px-3 py-1.5 hover:bg-muted">
          ← До списку кошторисів
        </Link>
      </div>
      <RepairOrderForm order={order} />
    </div>
  )
}
