import { fmtMoney } from "@/utils/pages/orders.helper";

export default function OrderItem({ item }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b p-4">
      <div className="flex items-center gap-3">
        {item.image ? (
          <img
            src={item.image}
            alt=""
            className="h-10 w-10 rounded object-cover"
          />
        ) : (
          <div className="h-10 w-10 rounded bg-gray-100" />
        )}
        <div>
          <div className="font-medium">{item.title}</div>
          {item.productId != null && (
            <div className="text-xs text-gray-500">
              ID товару: {String(item.productId)}
            </div>
          )}
        </div>
      </div>
      <div className="text-right text-sm">
        <div>×{item.qty}</div>
        <div className="text-gray-600">{fmtMoney(item.price)}</div>
      </div>
    </div>
  );
}
