export type LineItem = {
  productId: number;
  title: string;
  code: string;
  price: number;
  qty: number;
  quantityStore: number;
};

type Props = {
  items: LineItem[];
  onEdit: (idx: number) => void;
  onRemove: (idx: number) => void;
};

export default function InvoiceLineItems({ items, onEdit, onRemove }: Props) {
  return (
    <>
      {items.length > 0 && (
        <div className="rounded-md border bg-white overflow-hidden">
          <div className="max-h-[400px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 sticky top-0 z-10">
              <tr>
                <th className="px-3 py-2 text-left font-medium text-gray-600">Товар</th>
                <th className="w-32 px-3 py-2 text-right font-medium text-gray-600">
                  Нова ціна, €
                </th>
                <th className="w-28 px-3 py-2 text-right font-medium text-gray-600">
                  Надійшло
                </th>
                <th className="w-16 px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, idx) => (
                <tr key={it.productId} className="border-t">
                  <td className="px-3 py-2">
                    <span className="font-medium text-gray-800">{it.title}</span>
                    {it.code && (
                      <span className="ml-2 text-xs text-gray-400">[{it.code}]</span>
                    )}
                    <div className="mt-0.5 text-xs text-gray-400">
                      На складі: {it.quantityStore}
                      <span className="mx-1">→</span>
                      <span className="font-medium text-gray-600">
                        {it.quantityStore + it.qty}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right font-medium text-gray-800">
                    {it.price.toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right font-medium text-gray-800">
                    {it.qty}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit(idx)}
                        className="text-gray-400 hover:text-blue-500"
                        aria-label="Редагувати"
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemove(idx)}
                        className="text-gray-400 hover:text-red-500"
                        aria-label="Видалити"
                      >
                        ✕
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      <input type="hidden" name="items" value={JSON.stringify(items)} readOnly />
    </>
  );
}
