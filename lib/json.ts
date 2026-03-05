// Перетворює BigInt -> number (або string), Decimal -> toJSON(), тощо
export function toPlain<T = any>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_k, v) => {
      if (typeof v === 'bigint') return Number(v); // або v.toString()
      if (v && typeof v === 'object' && 'toJSON' in v) return (v as any).toJSON();
      return v;
    })
  );
}