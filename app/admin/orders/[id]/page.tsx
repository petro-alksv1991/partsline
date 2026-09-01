import OrderForm from "@/components/admin/OrderForm";
import { PriceUtils } from "@/utils/common/price.utils";
import { Order } from "@prisma/client";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrderById, updateOrder } from "@/actions/admin/orders.action";
import { Status } from "@/utils/common/status-action.utils";

export default async function OrderEditPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const orderId = Number(params.id);

  if (!Number.isInteger(orderId) || orderId <= 0) notFound();

  const order = await getOrderById(orderId);

  if (!order) notFound();

  async function handleAction(formatDate: FormData) {
    "use server";

    const result = await updateOrder(order, formatDate);

    if (result?.status !== Status.ERROR) {
      revalidatePath("/admin/orders");
      revalidatePath(`/admin/orders/${orderId}`);
    }

    return result
  }

  return (
    <div className="space-y-5 overflow-auto">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Переглянути замовоення</h1>
        <Link
          href="/admin/orders"
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку замовлень
        </Link>
      </div>
      <OrderForm order={order} handleAction={handleAction} />
    </div>
  );
}
