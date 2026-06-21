import Message from "@/components/common/message/Message";
import { MessageType } from "@/components/common/message/message-type.enum";
import {
  Field,
  FieldContent,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { deliveryPrice, toEUR } from "@/utils/cart/cart.utils";
import { DeliveryType, isPickupDelivery } from "@/utils/cart/delivery.utils";
import type { Customer } from "@/types/cart.type";

type Props = {
  customer: Customer;
  setCustomer: React.Dispatch<React.SetStateAction<Customer>>;
  deliveryType: DeliveryType;
  setDeliveryType: (type: DeliveryType) => void;
  submitting: boolean;
  error: string | null;
  onSubmit: () => void;
  onBack: () => void;
};

export function CheckoutForm({
  customer,
  setCustomer,
  deliveryType,
  setDeliveryType,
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

      <FieldSet>
        <FieldLegend>Mode de livraison</FieldLegend>
        <RadioGroup
          value={deliveryType}
          onValueChange={(value) => setDeliveryType(value as DeliveryType)}
          className="flex flex-col gap-3"
        >
          <Field orientation="horizontal" className="items-center gap-3">
            <RadioGroupItem value={DeliveryType.PICKUP} id="delivery-pickup" />
            <FieldContent>
              <FieldLabel htmlFor="delivery-pickup" className="cursor-pointer">
                Retrait à l&apos;entrepôt Gonesse{" "}
                <span className="text-muted-foreground">(livraison {toEUR(0)})</span>
              </FieldLabel>
            </FieldContent>
          </Field>
          <Field orientation="horizontal" className="items-center gap-3">
            <RadioGroupItem value={DeliveryType.HOME} id="delivery-home" />
            <FieldContent>
              <FieldLabel htmlFor="delivery-home" className="cursor-pointer">
                Livraison à domicile{" "}
                <span className="text-muted-foreground">
                  (livraison {toEUR(deliveryPrice)})
                </span>
              </FieldLabel>
            </FieldContent>
          </Field>
        </RadioGroup>
      </FieldSet>

      {isPickup && (
        <div className="rounded-md border bg-gray-50 px-4 py-3 text-sm text-gray-700">
          <p className="mb-1 font-medium text-gray-900">Adresse de l&apos;entrepôt</p>
          <p>17 bis Rue Gay Lussac, 95500 Gonesse</p>
        </div>
      )}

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
              <label htmlFor="checkout-country" className="mb-1 block text-sm text-gray-600">
                Pays
              </label>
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
              <label className="mb-1 block text-sm text-gray-600">Ville</label>
              <input
                required
                autoComplete="new-password"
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
            <label className="mb-1 block text-sm text-gray-600">Code postal</label>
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
          Retour au panier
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
