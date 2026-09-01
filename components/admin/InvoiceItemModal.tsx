export type ProductHit = {
  id: number;
  title: string;
  code: string | null;
  price: string;
  quantityStore: number;
};

export type ModalState = {
  hit: ProductHit;
  incomingQty: number;
  newPrice: number;
};

type Props = {
  modal: ModalState;
  onClose: () => void;
  onChange: (updated: ModalState) => void;
  onConfirm: () => void;
};

export default function InvoiceItemModal({ modal, onClose, onChange, onConfirm }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
      <div className="my-auto w-full max-w-md rounded-xl border bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900">{modal.hit.title}</h2>
            {modal.hit.code && (
              <p className="mt-0.5 text-xs text-gray-400">Код: {modal.hit.code}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ml-4 mt-0.5 text-gray-400 hover:text-gray-600"
            aria-label="Закрити"
          >
            ✕
          </button>
        </div>

        <div className="space-y-5 px-5 py-5">
          <div className="grid grid-cols-2 gap-3 rounded-lg border bg-gray-50 px-4 py-3 text-sm">
            <div>
              <p className="text-xs text-gray-500">Поточна к-сть на складі</p>
              <p className="mt-0.5 text-lg font-semibold text-gray-800">
                {modal.hit.quantityStore}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Поточна ціна</p>
              <p className="mt-0.5 text-lg font-semibold text-gray-800">
                {parseFloat(modal.hit.price).toFixed(2)} €
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">К-сть що надходить</label>
              <input
                type="number"
                min="0"
                step="1"
                value={modal.incomingQty}
                onChange={(e) =>
                  onChange({ ...modal, incomingQty: parseInt(e.target.value) || 0 })
                }
                className="rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Нова ціна, €</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={modal.newPrice}
                onChange={(e) =>
                  onChange({ ...modal, newPrice: parseFloat(e.target.value) || 0 })
                }
                className="rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300"
              />
            </div>
          </div>

          <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            Після надходження:{" "}
            <span className="font-semibold">
              {modal.hit.quantityStore} + {modal.incomingQty} ={" "}
              {modal.hit.quantityStore + modal.incomingQty}
            </span>{" "}
            од.
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            Скасувати
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
          >
            Додати до накладної
          </button>
        </div>
      </div>
    </div>
  );
}
