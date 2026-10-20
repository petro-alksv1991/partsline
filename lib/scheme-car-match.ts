/** `carName` з головної — це марка і модель через пробіл. Порівнюємо з тими самими полями авто схеми. */
export function normalizeCarName(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

export function schemeCarNameKey(brand: string, model: string) {
  return normalizeCarName(`${brand} ${model}`);
}
