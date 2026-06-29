import {
  Field,
  FieldContent,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { deliveryPrice, toEUR } from "@/utils/cart/cart.utils";
import { DeliveryType } from "@/utils/cart/delivery.utils";

type Props = {
  deliveryType: DeliveryType;
  setDeliveryType: (type: DeliveryType) => void;
  onBack: () => void;
  onNext: () => void;
};

export function CartStep2({ deliveryType, setDeliveryType, onBack, onNext }: Props) {
  return (
    <div className="mx-auto max-w-xl space-y-4 rounded-md border bg-white p-4 sm:p-6">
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

      {deliveryType === DeliveryType.PICKUP && (
        <div className="rounded-md border bg-gray-50 px-4 py-3 text-sm text-gray-700">
          <p className="mb-1 font-medium text-gray-900">Adresse de l&apos;entrepôt</p>
          <p>17 bis Rue Gay Lussac, 95500 Gonesse</p>
        </div>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-full rounded-md border px-4 py-3 text-sm hover:bg-gray-50 sm:w-auto sm:py-2"
        >
          Retour
        </button>
        <button
          type="button"
          onClick={onNext}
          className="w-full rounded-md bg-black px-4 py-3 text-sm text-white sm:w-auto sm:py-2"
        >
          Continuer
        </button>
      </div>
    </div>
  );
}
