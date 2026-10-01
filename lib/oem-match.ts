export const normalize = (ref: string) => ref.toUpperCase().replace(/[^A-Z0-9]/g, '');

export function getRefs(
  p: { sku: string | null; code: string | null; crossCode: string | null },
): string[] {
  const refs: string[] = [];
  if (p.sku)  refs.push(p.sku);
  if (p.code) refs.push(p.code);
  if (p.crossCode) {
    refs.push(
      ...p.crossCode
        .split(/[,;\r\n]+/)
        .map(r => r.trim())
        .filter(r => r.length > 0)
        .map(r => r.replace(/^(?=[^:]*[A-Za-z])[^:]+:\s*(?=[A-Za-z0-9])/, '')),
    );
  }
  return refs;
}
