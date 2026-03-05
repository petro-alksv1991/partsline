export function normalizePartCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}