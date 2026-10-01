export function normalizeRef(ref: string | null | undefined): string {
  if (!ref) return '';
  return ref.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
