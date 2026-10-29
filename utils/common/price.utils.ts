import { Prisma, Role } from "@prisma/client";

export class PriceUtils {
  static getPrice(price: any, proDiscount: number, role: Role): number {
    const priceNumber = PriceUtils.convertDecimalToNumber(price);
    if (role != Role.USER_PRO) return priceNumber;

    const discount = (priceNumber * proDiscount) / 100;
    const newPrice = priceNumber - discount;

    return +newPrice.toFixed(2);
  }

  //Акуратно перетворюємо Decimal у number
  static convertDecimalToNumber(d: any): number {
    if (typeof d === "number") return d;
    if (typeof d === "string") return parseFloat(d);
    return parseFloat(d?.toString?.() ?? "0");
  }

  static transformDecimal(obj: any) {
    if (obj instanceof Prisma.Decimal) {
      return obj.toNumber();
    }
    // Date has no enumerable fields, so walking it would turn it into {}.
    if (obj instanceof Date) return obj;
    if (Array.isArray(obj)) {
      return obj.map((item) => PriceUtils.transformDecimal(item));
    }
    if (obj !== null && typeof obj === "object") {
      return Object.fromEntries(
        Object.entries(obj).map(([k, v]) => [
          k,
          PriceUtils.transformDecimal(v),
        ]),
      );
    }
    return obj;
  }

  static formatPrice(price: number | null): string {
    if (price == null) return "—"
    return `${price.toFixed(2)} €`
  }
}
