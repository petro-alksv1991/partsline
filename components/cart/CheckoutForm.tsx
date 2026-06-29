import Message from "@/components/common/message/Message";
import { MessageType } from "@/components/common/message/message-type.enum";
import { isPickupDelivery } from "@/utils/cart/delivery.utils";
import type { Customer } from "@/types/cart.type";
import type { DeliveryType } from "@/utils/cart/delivery.utils";

type Props = {
  customer: Customer;
  setCustomer: React.Dispatch<React.SetStateAction<Customer>>;
  deliveryType: DeliveryType;
  submitting: boolean;
  error: string | null;
  onSubmit: () => void;
  onBack: () => void;
};

export function CheckoutForm({
  customer,
  setCustomer,
  deliveryType,
  submitting,
  error,
  onSubmit,
  onBack,
}: Props) {
  const isPickup = isPickupDelivery(deliveryType);

  const field = (key: keyof Customer) => ({
    value: customer[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setCustomer((s) => ({ ...s, [key]: e.target.value })),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      autoComplete="off"
      className="mx-auto max-w-xl space-y-4 rounded-md border bg-white p-4 sm:p-6"
    >
      {error && <Message message={error} severity={MessageType.ERROR} />}


      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm text-gray-600">Prénоm*</label>
          <input
            required
            autoComplete="off"
            className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
            {...field("firstName")}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-gray-600">Nоm*</label>
          <input
            required
            autoComplete="off"
            className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
            {...field("lastName")}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm text-gray-600">Contact (tél.)*</label>
          <input
            inputMode="tel"
            autoComplete="off"
            required
            className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
            {...field("phone")}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-gray-600">Е-mail</label>
          <input
            inputMode="email"
            autoComplete="off"
            className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
            {...field("email")}
          />
        </div>
      </div>

      {!isPickup && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-sm text-gray-600">
                Pays
              </span>
              <input
                id="checkout-country"
                name="customer_country"
                required
                autoComplete="new-password"
                className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
                {...field("country")}
              />
            </div>
            <div>
              <span className="mb-1 block text-sm text-gray-600">Ville</span>
              <input
                required
                autoComplete="none"
                className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
                {...field("city")}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm text-gray-600">Rue</label>
              <input
                required
                autoComplete="new-password"
                className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
                {...field("street")}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm text-gray-600">Numéro de maison</label>
              <input
                inputMode="numeric"
                required
                autoComplete="new-password"
                className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
                {...field("house")}
              />
            </div>
          </div>

          <div>
            <span className="mb-1 block text-sm text-gray-600">Code postal</span>
            <input
              inputMode="numeric"
              required
              autoComplete="new-password"
              className="w-full rounded-md border px-3 py-2 text-sm sm:text-base"
              {...field("zip")}
            />
          </div>
        </>
      )}

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-md border px-4 py-2 text-sm hover:bg-gray-50"
        >
          Retour
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex min-w-[150px] justify-center rounded-md bg-black px-4 py-2 text-sm text-white disabled:opacity-50 sm:min-w-[180px] sm:text-base"
        >
          {submitting ? (
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : (
            "Valider la commande"
          )}
        </button>
      </div>
    </form>
  );
}
