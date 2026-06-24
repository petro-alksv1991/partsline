import { DeliveryType } from "@prisma/client";

export { DeliveryType };

export function parseDeliveryType(value: unknown): DeliveryType {
  return value === DeliveryType.PICKUP ? DeliveryType.PICKUP : DeliveryType.HOME;
}

export function isPickupDelivery(deliveryType: DeliveryType): boolean {
  return deliveryType === DeliveryType.PICKUP;
}

export const emptyCustomerAddress = () =>
  ({
    country: "",
    city: "",
    street: "",
    house: "",
    zip: "",
  }) as const;
