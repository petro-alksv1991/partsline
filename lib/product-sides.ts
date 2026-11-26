export const PRODUCT_SIDE_VALUES = [
  "FRONT_LEFT",
  "FRONT_RIGHT",
  "REAR_LEFT",
  "REAR_RIGHT",
  "REAR",
  "FRONT",
  "LEFT",
  "RIGHT",
] as const;

export type ProductSideValue = (typeof PRODUCT_SIDE_VALUES)[number];

export const PRODUCT_SIDE_LABELS: Record<ProductSideValue, string> = {
  FRONT_LEFT: "Перед лівий бік",
  FRONT_RIGHT: "Перед правий бік",
  REAR_LEFT: "Зад лівий бік",
  REAR_RIGHT: "Зад правий бік",
  REAR: "Зад",
  FRONT: "Перед",
  LEFT: "Лівий",
  RIGHT: "Правий",
};

export const PRODUCT_SIDES = PRODUCT_SIDE_VALUES.map((value) => ({
  value,
  label: PRODUCT_SIDE_LABELS[value],
}));

const PRODUCT_SIDE_SET = new Set<string>(PRODUCT_SIDE_VALUES);

export function parseProductSide(
  raw: FormDataEntryValue | null,
): { side: ProductSideValue | null } | null {
  if (raw == null || String(raw).trim() === "") return { side: null };
  const value = String(raw);
  if (!PRODUCT_SIDE_SET.has(value)) return null;
  return { side: value as ProductSideValue };
}
