export function slugify(s: string) {
  if (!s) return '';
  return s
    .toLowerCase()
    .replace(/['''`]/g, ' ')              // "d'embrayage" → "d embrayage" (not "dembrayage")
    .replace(/[^a-zа-яіїє0-9\s-]/gi, '')
    .trim()
    .replace(/\s+/g, '-');
}


export function slugForProduct(s: string): string {
  return s
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['"]/g, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}