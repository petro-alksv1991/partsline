import StripeCheckout from "@/components/payments/StripeCheckout.client";
import type { CreatedOrder } from "@/types/cart.type";

type Props = {
  order: CreatedOrder;
};

export function CartStep3({ order }: Props) {
  return (
    <div className="mx-auto max-w-xl space-y-4 rounded-md border bg-white p-4 sm:p-6">
      <h2 className="text-lg font-semibold">Commande créée</h2>
      <p className="text-sm text-gray-700">
        Numéro de commande :{" "}
        <strong>#{(order as any)?.id ?? "—"}</strong>
      </p>
      {order?.id && <StripeCheckout orderId={+order.id} />}
    </div>
  );
}
